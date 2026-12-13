import {spawnSync} from 'node:child_process';
import {readFileSync,lstatSync,realpathSync} from 'node:fs';
import {isAbsolute} from 'node:path';
import {performance} from 'node:perf_hooks';
import {hash,rootOf,snapshot,clean} from './git.mjs';
import {inside} from './trust-path.mjs';
import {inspect} from './integrity.mjs';
import {VERSION} from './verify.mjs';

const rec=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const own=(o,k)=>Object.hasOwn(o,k);
const only=(o,keys)=>rec(o)&&Object.keys(o).every(k=>keys.includes(k));
const identifier=k=>typeof k==='string'&&/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/.test(k)&&!['constructor','prototype'].includes(k);
const integer=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const text=(x,n)=>typeof x==='string'&&Buffer.byteLength(x)<=n;
const domain=(x)=>integer(x,-1000000,1000000);
function typeExpression(e,fields,outputs,depth=0,budget={n:0}){
  if(depth>16||++budget.n>128)throw Error('Property expression exceeds depth or node limit');
  if(typeof e==='boolean')return 'boolean';
  if(Number.isSafeInteger(e))return 'integer';
  if(!rec(e))throw Error('Expected boolean, safe integer, reference or operator');
  if(only(e,['input'])&&own(e,'input')&&identifier(e.input)&&own(fields,e.input))return 'integer';
  if(only(e,['output'])&&own(e,'output')&&identifier(e.output)&&own(outputs,e.output))return outputs[e.output];
  if(!only(e,['op','args'])||!Array.isArray(e.args)||e.args.length<1||e.args.length>8)throw Error('Invalid expression');
  const t=e.args.map(a=>typeExpression(a,fields,outputs,depth+1,budget));
  const all=(kind,n)=>t.length===n&&t.every(x=>x===kind);
  if(['eq','ne'].includes(e.op)&&t.length===2&&t[0]===t[1])return 'boolean';
  if(['lt','lte','gt','gte'].includes(e.op)&&all('integer',2))return 'boolean';
  if(['add','sub'].includes(e.op)&&all('integer',2))return 'integer';
  if(['and','or'].includes(e.op)&&t.length>=2&&t.every(x=>x==='boolean'))return 'boolean';
  if(e.op==='not'&&all('boolean',1))return 'boolean';
  if(e.op==='implies'&&all('boolean',2))return 'boolean';
  if(e.op==='if'&&t.length===3&&t[0]==='boolean'&&t[1]===t[2])return t[1];
  throw Error('Unsupported operator or incompatible operand types: '+String(e.op));
}
function value(e,input,output){
  if(typeof e!=='object')return e;
  if(own(e,'input'))return input[e.input];
  if(own(e,'output'))return output[e.output];
  const v=i=>value(e.args[i],input,output);
  switch(e.op){
    case 'and':return e.args.every(a=>value(a,input,output));
    case 'or':return e.args.some(a=>value(a,input,output));
    case 'not':return !v(0);
    case 'implies':return !v(0)||v(1);
    case 'if':return v(0)?v(1):v(2);
    case 'eq':return v(0)===v(1);
    case 'ne':return v(0)!==v(1);
    case 'lt':return v(0)<v(1);
    case 'lte':return v(0)<=v(1);
    case 'gt':return v(0)>v(1);
    case 'gte':return v(0)>=v(1);
    case 'add':case 'sub':{
      const n=e.op==='add'?v(0)+v(1):v(0)-v(1);
      if(!Number.isSafeInteger(n))throw Error('Unsafe integer arithmetic');
      return n;
    }
    default:throw Error('Invalid operator');
  }
}
export function readPropertyPolicy(path){
  const stat=lstatSync(path);
  if(!stat.isFile()||stat.size>1000000)throw Error('Property policy must be a regular file <=1 MB');
  const bytes=readFileSync(path);if(bytes.length>1000000)throw Error('Property policy too large');
  const p=JSON.parse(bytes);
  if(!only(p,['version','argv','fields','outputs','properties','mode','maxCases','seed','timeoutMs','maxTotalMs','maxShrink'])||p.version!==1)throw Error('Invalid version 1 property policy');
  if(!Array.isArray(p.argv)||p.argv.length<1||p.argv.length>50||!p.argv.every(x=>text(x,8192)&&!x.includes('\0'))||!isAbsolute(p.argv[0]))throw Error('Absolute runner executable and bounded argv required');
  if(!rec(p.fields)||Object.keys(p.fields).length<1||Object.keys(p.fields).length>8)throw Error('Specify 1–8 integer input fields');
  let size=1n;
  for(const [k,r] of Object.entries(p.fields)){
    if(!identifier(k)||!only(r,['min','max'])||!domain(r.min)||!domain(r.max)||r.min>r.max)throw Error('Invalid integer field domain');
    size*=BigInt(r.max-r.min+1);
  }
  if(!rec(p.outputs)||Object.keys(p.outputs).length<1||Object.keys(p.outputs).length>16||Object.entries(p.outputs).some(([k,v])=>!identifier(k)||!['integer','boolean'].includes(v)))throw Error('Specify 1–16 typed output fields');
  if(!Array.isArray(p.properties)||!p.properties.length||p.properties.length>16)throw Error('Specify 1–16 properties');
  const ids=new Set();
  for(const q of p.properties){
    if(!only(q,['id','requirement','assert'])||!identifier(q.id)||ids.has(q.id)||!text(q.requirement,1000)||!q.requirement.trim())throw Error('Invalid or duplicate property');
    ids.add(q.id);
    if(typeExpression(q.assert,p.fields,p.outputs)!=='boolean')throw Error('Property assertion must return boolean');
  }
  if(!['sample','exhaustive'].includes(p.mode)||!integer(p.maxCases,1,128)||!integer(p.seed,0,4294967295)||!integer(p.timeoutMs,100,10000)||!integer(p.maxTotalMs,100,120000)||!integer(p.maxShrink,0,32))throw Error('Invalid sampling or execution budget');
  if(p.mode==='exhaustive'&&size>BigInt(p.maxCases))throw Error('Exhaustive domain exceeds maxCases; choose sampling explicitly');
  return {...p,domainSize:size.toString(),digest:hash(bytes)};
}
const anchor=r=>Math.max(r.min,Math.min(0,r.max));
const fieldsOf=p=>Object.keys(p.fields).sort();
const tuple=(names,fn)=>Object.fromEntries(names.map((k,i)=>[k,fn(k,i)]));
export function generateCases(p){
  const names=fieldsOf(p),cases=[],seen=new Set();
  const add=x=>{
    const key=JSON.stringify(x);
    if(!seen.has(key)&&cases.length<p.maxCases){seen.add(key);cases.push(x);}
  };
  const size=BigInt(p.domainSize);
  if(p.mode==='exhaustive'||size<=BigInt(p.maxCases)){
    const enumerate=(i,x)=>{
      if(i===names.length){add({...x});return;}
      const k=names[i],r=p.fields[k];
      for(let n=r.min;n<=r.max;n++)enumerate(i+1,{...x,[k]:n});
    };
    enumerate(0,{});return cases;
  }
  add(tuple(names,k=>anchor(p.fields[k])));
  add(tuple(names,k=>p.fields[k].min));add(tuple(names,k=>p.fields[k].max));
  for(const k of names){
    const r=p.fields[k];
    for(const n of [r.min,r.max,-1,0,1,r.min+1,r.max-1]){
      if(n>=r.min&&n<=r.max)add(tuple(names,j=>j===k?n:anchor(p.fields[j])));
    }
  }
  // SHA-256 based deterministic sampling, independent of Math.random.
  // Modulo mapping is not a statistically uniform sampling guarantee.
  for(let i=0;i<p.maxCases*32&&cases.length<p.maxCases;i++){
    add(tuple(names,k=>{
      const r=p.fields[k],h=parseInt(hash(JSON.stringify([p.seed,i,k])).slice(0,8),16);
      return r.min+h%(r.max-r.min+1);
    }));
  }
  return cases;
}
function replayCase(p,raw){
  if(!text(raw,8192))throw Error('Replay input too large');
  const x=JSON.parse(raw),names=fieldsOf(p);
  if(!rec(x)||Object.keys(x).length!==names.length||names.some(k=>!own(x,k)||!integer(x[k],p.fields[k].min,p.fields[k].max)))throw Error('Replay must specify every input field within its domain');
  return tuple(names,k=>x[k]);
}
function execute(root,p,input,timeoutMs){
  const r=spawnSync(p.argv[0],p.argv.slice(1),{cwd:root,input:JSON.stringify(input)+'\n',shell:false,timeout:timeoutMs,
    killSignal:'SIGKILL',maxBuffer:65536,stdio:['pipe','pipe','pipe'],windowsHide:true});
  const result={state:'inconclusive',reason:null,property:null,exitCode:r.status,
    stdoutDigest:r.stdout?hash(r.stdout):null,stderrDigest:r.stderr?hash(r.stderr):null};
  if(r.error||r.signal||r.status===null){result.reason='execution-incomplete';return result;}
  if(r.status!==0){result.state='fail';result.reason='unexpected-exit';return result;}
  let output;
  try{output=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(r.stdout));}
  catch{result.state='fail';result.reason='invalid-json-output';return result;}
  if(!rec(output)||Object.entries(p.outputs).some(([k,t])=>!own(output,k)||(t==='integer'?!Number.isSafeInteger(output[k]):typeof output[k]!=='boolean'))){
    result.state='fail';result.reason='output-schema-mismatch';return result;
  }
  try{
    for(const q of p.properties)if(!value(q.assert,input,output)){
      result.state='fail';result.reason='property-false';result.property=q.id;return result;
    }
  }catch{result.reason='property-evaluation-incomplete';return result;}
  result.state='pass';return result;
}
const sameFailure=(a,b)=>b.state==='fail'&&a.reason===b.reason&&a.property===b.property&&(a.reason!=='unexpected-exit'||a.exitCode===b.exitCode);
function shrinkCandidates(p,input){
  const candidates=[];
  for(const k of fieldsOf(p)){
    const target=anchor(p.fields[k]),n=input[k],distance=Math.abs(n-target);
    for(const next of new Set([target,target+Math.trunc((n-target)/2),n-Math.sign(n-target)])){
      if(next>=p.fields[k].min&&next<=p.fields[k].max&&Math.abs(next-target)<distance)candidates.push({...input,[k]:next});
    }
  }
  return candidates;
}
export function runProperties({cwd=process.cwd(),base,head='HEAD',policyPath,replay}={}){
  if(!base||!policyPath)throw Error('property-run requires --base and --policy');
  const root=realpathSync.native(rootOf(cwd)),path=realpathSync.native(policyPath);
  if(inside(root,path))throw Error('Property policy must be outside checkout');
  const p=readPropertyPolicy(path),s=snapshot(root,{mode:'range',base,head});
  const {findings,limitations}=inspect(root,s);
  const cases=replay===undefined?generateCases(p):[replayCase(p,replay)];
  const out={schemaVersion:1,toolVersion:VERSION,kind:'property-check',verdict:'inconclusive',
    scope:'Observed integer-domain cases under a trusted runner. Even exhaustive input enumeration is not a proof of arbitrary program behavior.',
    input:{base:s.baseSha,head:s.headSha,sha256:s.digest,policySha256:p.digest},
    generator:{algorithm:'sha256-integer-v1',seed:p.seed,mode:replay===undefined?p.mode:'replay',domainSize:p.domainSize,plannedCases:cases.length},
    properties:p.properties.map(q=>({id:q.id,requirement:q.requirement})),
    primary:{attempted:0,passed:0,failed:0,inconclusive:0},shrinkAttempts:0,confirmed:false,counterexample:null,findings,limitations};
  const start=performance.now(),deadline=start+p.maxTotalMs;
  const stable=()=>{try{
    const after=snapshot(root,{mode:'range',base:s.baseSha,head:s.headSha});
    return after.current===s.headSha&&after.digest===s.digest&&clean(root)&&readPropertyPolicy(path).digest===p.digest;
  }catch{return false;}};
  const run=x=>{
    const remaining=Math.floor(deadline-performance.now());
    if(remaining<100)return {state:'inconclusive',reason:'total-budget-exhausted'};
    return execute(root,p,x,Math.min(remaining,p.timeoutMs));
  };
  const invalidate=()=>{
    out.limitations.push('Checkout or property policy changed; all observed evidence invalidated.');
    out.counterexample=null;out.confirmed=false;out.verdict='inconclusive';out.evidenceInvalidated=true;return out;
  };
  if(!stable()){out.limitations.push('Exact clean head and unchanged external policy required; no cases executed.');return out;}
  for(let index=0;index<cases.length;index++){
    const x=cases[index],r=run(x);
    out.primary.attempted++;out.primary[r.state==='pass'?'passed':r.state==='fail'?'failed':'inconclusive']++;
    if(!stable())return invalidate();
    if(r.state==='inconclusive'){out.limitations.push('Case '+index+' incomplete: '+r.reason);return out;}
    if(r.state==='pass')continue;
    let current=x,evidence=r;
    // Shrink only logical failures; do not conflate unrelated process errors.
    if(replay===undefined&&r.reason==='property-false'){
      let progress=true;
      while(progress&&out.shrinkAttempts<p.maxShrink){
        progress=false;
        for(const candidate of shrinkCandidates(p,current)){
          if(out.shrinkAttempts>=p.maxShrink||deadline-performance.now()<100)break;
          out.shrinkAttempts++;
          const trial=run(candidate);
          if(!stable())return invalidate();
          if(sameFailure(r,trial)){current=candidate;evidence=trial;progress=true;break;}
        }
      }
    }
    const confirmation=run(current);
    if(!stable())return invalidate();
    out.confirmed=sameFailure(evidence,confirmation);
    out.counterexample={caseIndex:index,originalInput:x,input:current,observation:evidence,confirmation,
      replayJson:JSON.stringify(current),minimization:'bounded coordinate shrinking, not a globally minimal guarantee'};
    if(!out.confirmed){out.limitations.push('Observed failure did not reproduce within the remaining budget.');return out;}
    out.verdict='failed';return out;
  }
  out.completeDomain=replay===undefined&&BigInt(cases.length)===BigInt(p.domainSize);
  if(replay!==undefined){out.limitations.push('Replay passed for one input only; full policy was not verified.');return out;}
  if(p.mode==='sample'&&cases.length<p.maxCases&&!out.completeDomain){out.limitations.push('Sampler did not produce the requested unique case count.');return out;}
  out.verdict=out.limitations.length?'inconclusive':out.findings.length?'review':'checks-passed';
  return out;
}
export function formatProperties(r){
  const out=['Lumi Verify | '+r.verdict.toUpperCase(),r.generator.mode+' | seed '+r.generator.seed+' | '+r.primary.passed+'/'+r.generator.plannedCases+' cases passed'];
  if(r.counterexample){
    out.push('[counterexample] '+(r.counterexample.observation.property||r.counterexample.observation.reason)+' '+r.counterexample.replayJson,
      'Reproduced: '+r.confirmed+' | shrink attempts: '+r.shrinkAttempts,
      'Replay with --replay and the same trusted policy and revision.');
  }
  for(const f of r.findings)out.push('[review] '+f.code+' '+JSON.stringify(f.path));
  for(const l of r.limitations)out.push('[unknown] '+JSON.stringify(l));
  return out.concat(r.scope).join('\n')+'\n';
}
