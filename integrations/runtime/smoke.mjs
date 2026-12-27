import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync,mkdirSync,rmSync,copyFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
import {chromium} from 'playwright';

const cli=fileURLToPath(new URL('../../bin/lumi-verify.mjs',import.meta.url));
const tmp=mkdtempSync(join(tmpdir(),'lumi-web-')),cwd=join(tmp,'app');
const policy=join(tmp,'intent.json'),file=join(cwd,'index.html');
const args=['--policy',policy,'--trust-project'];
const html='<!doctype html><html lang="en"><title>Checkout</title><main><h1>Cart</h1><button onclick="this.textContent=\'Done\'">Buy</button></main></html>';
const spec={version:1,id:'checkout',entry:'index.html',steps:[
  {selector:'button',click:true},{selector:'button',expectText:'Done'}]};
function run(expected,p=spec,flags=[]){
  writeFileSync(policy,JSON.stringify(p));
  const r=spawnSync(process.execPath,[cli,'web',...args,'--json',...flags],{cwd,encoding:'utf8',timeout:65000});
  assert.equal(r.status,expected,r.stdout+r.stderr);
  const report=JSON.parse(r.stdout);
  assert.equal(report.verdict,['pass','fail','unknown'][expected]);
  console.log(report.verdict,report.checks.filter(x=>x.status!=='pass').map(x=>x.id),report.durationMs);
  return report;
}
async function mcp(enabled){
  const client=new Client({name:'smoke',version:'1'});
  try{
    await client.connect(new StdioClientTransport({command:process.execPath,cwd,
      args:[cli,'mcp',...(enabled?args:[])],env:{...process.env}}));
    const tools=(await client.listTools()).tools.map(t=>t.name);
    assert.equal(tools.includes('verify_web'),enabled);
    const call=async name=>JSON.parse((await client.callTool({name,arguments:{}})).content[0].text);
    for(const tool of ['review','discover'])assert.equal((await call(tool)).verdict,'inconclusive');
    if(enabled){
      assert.equal((await call('verify_web')).verdict,'pass');
      writeFileSync(policy,JSON.stringify({...spec,id:'altered'}));
      assert.equal((await call('verify_web')).verdict,'unknown');
    }
  }finally{await client.close();}
}
try{
  mkdirSync(cwd);
  writeFileSync(file,html);
  for(const a of [['init','-q'],['add','.'],['-c','user.name=Smoke','-c','user.email=smoke@example.org','commit','-qm','init']])
    execFileSync('git',a,{cwd});
  assert.equal(spawnSync(process.execPath,[cli,'web','--policy',policy],{cwd}).status,3);
  run(2,{...spec,extra:true});
  run(2,{...spec,steps:[spec.steps[0]]});
  run(2,{...spec,assets:['../intent.json']});
  const gate=join(tmp,'gate.json');
  const combined=['--gate',gate,'--base','HEAD'];
  writeFileSync(gate,JSON.stringify({version:1,stages:[{id:'unit',kind:'check',policy:'unit.json'}]}));
  for(const code of [0,1]){
    writeFileSync(join(tmp,'unit.json'),JSON.stringify({version:1,commands:[
      {id:'example',argv:[process.execPath,'-e','process.exit('+code+')'],timeoutMs:5000,scope:'synthetic unit control'}]}));
    const result=run(code,spec,combined);
    assert.equal(result.stages[0].verdict,code?'failed':'checks-passed');
  }
  const ok=run(0,{...spec,accessibility:true,loadMs:15000},['--out',tmp]);
  const folder=join(tmp,ok.evidence);
  assert.deepEqual(JSON.parse(readFileSync(join(folder,'report.json'))),ok);
  assert.match(readFileSync(join(folder,'report.html'),'utf8'),/checkout/);
  copyFileSync(join(folder,'viewport.png'),join(tmp,'approved.png'));
  const visual={...spec,baseline:'approved.png'};
  run(0,visual);
  run(2,{...spec,baseline:'missing.png'});
  writeFileSync(file,html.replace(' lang="en"','').replace('<main>','<script>const start=performance.now();while(performance.now()-start<60){}</script><main>'));
  const audit=run(1,{...spec,accessibility:true,loadMs:10});
  for(const id of ['load','accessibility'])assert.equal(audit.checks.find(c=>c.id===id).status,'fail');
  writeFileSync(file,html.replace('Cart','Broken'));
  assert.ok(run(1,visual).checks.find(c=>c.id==='visual').value>0);
  writeFileSync(file,html.replace('Done','Oops')+'<script>fetch("https://invalid.example/private");throw Error("secret")</script>');
  const bad=run(1);
  for(const id of ['runtime-errors','external-requests','step-2-expectText'])
    assert.equal(bad.checks.find(c=>c.id===id).status,'fail');
  assert.doesNotMatch(JSON.stringify(bad),/secret|private/);
  writeFileSync(file,html.replace('<button','<button hidden'));
  run(1);
  run(2,spec,combined);
  const b=await chromium.launch({executablePath:process.env.LUMI_CHROMIUM});
  try{
    const page=await b.newPage();
    await page.setContent('<p>Invoice 42</p>');
    await page.pdf({path:join(tmp,'invoice.pdf')});
  }finally{await b.close();}
  writeFileSync(file,'<input type=file><button onclick="const a=document.createElement(\'a\');a.href=window.URL.createObjectURL(document.querySelector(\'input\').files[0]);a.download=\'test.pdf\';a.click()">Export</button>');
  const pdf=pdfText=>({...spec,steps:[{selector:'input',upload:'invoice.pdf'},{selector:'button',pdfText}]});
  run(0,pdf('Invoice 42'));
  run(1,pdf('Invoice 43'));
  writeFileSync(file,html);
  writeFileSync(policy,JSON.stringify(spec));
  await mcp(false);
  await mcp(true);
  console.log('MCP read-only, trusted web and changed policy controls passed');
}finally{rmSync(tmp,{recursive:true,force:true});}
