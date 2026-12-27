import {chromium} from 'playwright';
import {z} from 'zod';
import axe from 'axe-core';
import pixelmatch from 'pixelmatch';
import {PNG} from 'pngjs';
import {spawnSync} from 'node:child_process';
import {resolve,dirname,basename} from 'node:path';
import {realpathSync,lstatSync,readFileSync,mkdtempSync,writeFileSync} from 'node:fs';
import {hash,rootOf,commit} from '../../src/git.mjs';
import {inside} from '../../src/trust-path.mjs';
import {runGate,readGate} from '../../src/gate.mjs';
import {clean} from '../../src/git.mjs';
import {VERSION} from '../../src/verify.mjs';

const name=z.string().max(160).regex(/^[a-zA-Z0-9_-][a-zA-Z0-9._/-]*$/).refine(s=>!s.includes('..'));
const text=z.string().min(1).max(1024);
const selector={selector:text};
const action=z.union([
  z.strictObject({...selector,click:z.literal(true)}),
  z.strictObject({...selector,fill:text}),
  z.strictObject({...selector,upload:name}),
  z.strictObject({...selector,visible:z.literal(true)}),
  z.strictObject({...selector,expectText:text}),
  z.strictObject({...selector,pdfText:text})
]);
const schema=z.strictObject({
  version:z.literal(1),id:z.string().regex(/^[a-z][a-z0-9-]{0,63}$/),
  entry:name,assets:z.array(name).max(100).default([]),
  width:z.int().min(240).max(1920).default(390),
  height:z.int().min(240).max(1440).default(844),
  steps:z.array(action).min(1).max(30).refine(a=>a.some(s=>s.visible||s.expectText||s.pdfText)),
  loadMs:z.int().positive().max(15000).optional(),
  accessibility:z.boolean().default(false),
  baseline:name.optional()
});
const origin='https://lumi.invalid/';
function bytes(root,file,limit=8_000_000){
  const path=resolve(root,file),stat=lstatSync(path);
  if(!stat.isFile()||stat.size>limit||!inside(root,path))throw Error('Invalid input');
  const data=readFileSync(path);
  if(data.length>limit)throw Error('Oversized input');
  return data;
}
export function prepare(policy){
  const root=rootOf(process.cwd()),path=realpathSync(policy),dir=dirname(path);
  if(inside(root,path))throw Error('Policy must be external');
  const raw=bytes(dir,basename(path),65536);
  const p=schema.parse(JSON.parse(raw));
  let total=0;
  const assets=new Map(),fixtures=new Map();
  function add(map,base,file){
    const data=bytes(base,file);
    total+=data.length;
    if(total>32000000 || (base===dir && inside(root,resolve(base,file))))throw Error('Invalid fixture');
    map.set(file,data);
  }
  for(const file of [p.entry,...p.assets])add(assets,root,file);
  for(const step of p.steps)if(step.upload)add(fixtures,dir,step.upload);
  if(p.baseline)add(fixtures,dir,p.baseline);
  const digest=map=>hash(JSON.stringify(Array.from(map,([file,data])=>[file,hash(data)])));
  return {p,assets,fixtures,input:{head:commit(root,'HEAD'),policy:hash(raw),assets:digest(assets),fixtures:digest(fixtures)}};
}

function checkPdf(data,expected){
  const result=spawnSync('pdftotext',['-','-'],{input:data,timeout:4000,maxBuffer:1000000});
  if(result.error)throw Error('PDF reader unavailable');
  return result.status===0 && !result.stderr.length && result.stdout.toString().includes(expected);
}
async function step(page,s,fixtures){
  const el=page.locator(s.selector);
  if(s.click)return el.click();
  if(s.fill)return el.fill(s.fill);
  if(s.upload)return el.setInputFiles({name:basename(s.upload),mimeType:contentType(s.upload),buffer:fixtures.get(s.upload)});
  if(s.pdfText){
    const [download]=await Promise.all([page.waitForEvent('download'),el.click()]);
    const path=await download.path();
    return checkPdf(bytes(dirname(path),basename(path)),s.pdfText);
  }
  await el.waitFor({state:'visible'});
  if(s.expectText)return (await el.innerText()).trim()===s.expectText;
  return true;
}
function visual(data,baseline,width,height){
  for(const b of [data,baseline]){
    if(b.length<24||b.readUInt32BE(16)!==width||b.readUInt32BE(20)!==height)throw Error('Invalid baseline dimensions');
  }
  return pixelmatch(PNG.sync.read(data).data,PNG.sync.read(baseline).data,null,width,height,{threshold:0,includeAA:true});
}
export async function runWeb(policy,out,pin,gate){
  const start=Date.now(),checks=[];
  const record=(id,ok,value)=>checks.push({id,status:ok==null?'unknown':ok?'pass':'fail',value});
  let stages,browser,timer,shot,stage='inputs',input,id,version;
  try{
    const setup=prepare(policy);
    const {p,assets,fixtures}=setup;
    input=setup.input;
    id=p.id;
    stage='pinned-expectation';
    if(pin && (pin.policy!==input.policy||pin.fixtures!==input.fixtures))throw Error('Expectation changed');
    if(gate){
      stage='gate';
      const root=rootOf(process.cwd());
      const frozen=readGate(root,gate.policyPath);
      const result=runGate(gate);
      stages=result.stages.map(s=>({id:s.id,verdict:s.verdict,policy:s.policySha256}));
      input.gate=result.input.policySha256;
      input.base=result.input.base;
      for(const s of stages)record('gate-'+s.id,s.verdict==='checks-passed'?true:s.verdict==='failed'?false:null);
      record(stage,result.verdict==='checks-passed'?true:result.verdict==='failed'?false:null);
      stage='gate-preconditions';
      if(result.input.head!==input.head||result.evidenceInvalidated||!clean(root)||
         frozen.digest!==input.gate||result.stages.some(s=>s.verdict==='not-run'))
        throw Error('Gate unavailable');
      gate.stable=()=>clean(root)&&JSON.stringify(frozen)===JSON.stringify(readGate(root,gate.policyPath));
    }
    stage='browser';
    browser=await chromium.launch({executablePath:process.env.LUMI_CHROMIUM,timeout:10000});
    timer=setTimeout(()=>browser.close().catch(()=>{}),45000);
    version=browser.version();
    const {width,height}=p;
    const context=await browser.newContext({viewport:{width,height},offline:true,serviceWorkers:'block'});
    context.setDefaultTimeout(3000);
    let blocked=0,errors=0,missing=0;
    await context.routeWebSocket('**/*',socket=>{blocked++;socket.close();});
    await context.route('**/*',async route=>{
      const req=route.request(),url=req.url().split(/[?#]/)[0];
      const file=url.slice(origin.length);
      if(url.startsWith(origin)&&req.method()==='GET'&&assets.has(file)){
        return route.fulfill({body:assets.get(file),contentType:contentType(file)});
      }
      if(url.startsWith(origin))missing++;else blocked++;
      await route.abort();
    });
    context.on('weberror',()=>errors++);
    context.on('console',msg=>{if(msg.type()==='error')errors++;});
    const page=await context.newPage();
    context.on('page',()=>errors++);
    stage='load';
    const before=performance.now();
    await page.goto(origin+p.entry);
    const elapsed=Math.ceil(performance.now()-before);
    record(stage,!p.loadMs||elapsed<=p.loadMs,elapsed);
    for(const [i,s] of p.steps.entries()){
      stage='step-'+(i+1)+'-'+Object.keys(s).find(k=>k!=='selector');
      try{
        const ok=await step(page,s,fixtures);
        record(stage,ok!==false);
        if(ok===false)break;
      }catch(e){
        record(stage,e.name==='TimeoutError'&&browser.isConnected()?false:null);
        break;
      }
    }
    const done=checks.filter(c=>c.id.startsWith('step-')).length;
    for(let i=done;i<p.steps.length;i++)record('step-'+(i+1)+'-not-run',null);
    if(p.accessibility){
      stage='accessibility';
      await page.addScriptTag({content:axe.source});
      const a=await page.evaluate(async()=>{
        const result=await window.axe.run();
        return {violations:result.violations.length,incomplete:result.incomplete.length,
          rules:result.violations.slice(0,20).map(v=>v.id)};
      });
      if(!Number.isInteger(a.violations)||!Number.isInteger(a.incomplete)||!Array.isArray(a.rules)||
         !a.rules.every(r=>typeof r==='string'&&/^[a-z0-9-]{1,80}$/.test(r)))throw Error('Invalid axe result');
      record(stage,a.violations?false:a.incomplete?null:true,a);
    }
    if(p.baseline||out){
      stage='screenshot';
      shot=await page.screenshot({animations:'disabled'});
      if(p.baseline){
        stage='visual';
        const n=visual(shot,fixtures.get(p.baseline),width,height);
        record(stage,n===0,n);
      }
    }
    stage='observation';
    await page.waitForTimeout(250);
    record('external-requests',blocked===0,blocked);
    record('assets',missing?null:true,missing);
    record('runtime-errors',missing?null:errors===0,errors);
    stage='stable-inputs';
    const after=prepare(policy).input;
    record(stage,Object.keys(after).every(k=>after[k]===input[k])&&(!gate||gate.stable())?true:null);
  }catch{record(stage,null);}
  finally{clearTimeout(timer);await browser?.close().catch(()=>{});}
  const verdict=checks.some(c=>['stable-inputs','gate-preconditions'].includes(c.id)&&c.status==='unknown')?'unknown':checks.some(c=>c.status==='fail')?'fail':checks.some(c=>c.status==='unknown')?'unknown':'pass';
  const report={schemaVersion:1,toolVersion:VERSION,kind:'web',id,input,stages,browser:version,verdict,checks,
    durationMs:Date.now()-start,scope:'Declared static inputs and steps only. Observation ends 250 ms after checks.'};
  if(out){
    const folder=mkdtempSync(resolve(realpathSync(out),'lumi-'));
    const save=(file,data)=>writeFileSync(resolve(folder,file),data,{flag:'wx',mode:0o600});
    if(shot)save('viewport.png',shot);
    report.evidence=basename(folder);
    save('report.json',JSON.stringify(report,null,2));
    const safe=JSON.stringify(report,null,2).replaceAll('&','&amp;').replaceAll('<','&lt;');
    save('report.html','<!doctype html><meta charset="utf-8"><title>Lumi Verify</title><h1>Lumi Verify · '+verdict+'</h1><pre>'+safe+'</pre>'+(shot?'<img src="viewport.png" alt="Observed viewport">':''));
  }
  return report;
}
function contentType(file){
  const ext=file.split('.').pop().toLowerCase();
  return new Map(Object.entries({pdf:'application/pdf',txt:'text/plain',html:'text/html',css:'text/css',js:'text/javascript',mjs:'text/javascript',
    json:'application/json',svg:'image/svg+xml',png:'image/png',jpg:'image/jpeg',wasm:'application/wasm',woff2:'font/woff2'})).get(ext)??'application/octet-stream';
}
