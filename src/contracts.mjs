import {spawnSync} from 'node:child_process';
import {readFileSync,lstatSync,realpathSync} from 'node:fs';
import {isAbsolute} from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {hash,rootOf,snapshot,clean} from './git.mjs';
import {inside} from './trust-path.mjs';
import {VERSION} from './verify.mjs';
import {inspect} from './integrity.mjs';

const own=(o,k)=>Object.hasOwn(o,k);
const record=o=>o&&typeof o==='object'&&!Array.isArray(o);
const boundedText=(s,n)=>typeof s==='string'&&Buffer.byteLength(s,'utf8')<=n;
const keys=(o,allowed)=>Object.keys(o).every(k=>allowed.includes(k));
function finiteJson(value){
  const pending=[value];let nodes=0;
  while(pending.length){
    if(++nodes>100000)return false;
    const v=pending.pop();
    if(typeof v==='number'&&!Number.isFinite(v))return false;
    if(v&&typeof v==='object')for(const child of Object.values(v))pending.push(child);
  }
  return true;
}
export function readContract(path){
  const stat=lstatSync(path);
  if(!stat.isFile()||stat.size>1000000)throw Error('Contract must be a regular file no larger than 1 MB');
  const bytes=readFileSync(path);
  if(bytes.length>1000000)throw Error('Contract too large');
  const p=JSON.parse(bytes),ids=new Set();
  if(!record(p)||!keys(p,['version','cases'])||p.version!==1||!Array.isArray(p.cases)||!p.cases.length||p.cases.length>40)throw Error('Expected version 1 contract with 1–40 cases');
  let budget=0;
  for(const c of p.cases){
    if(!record(c)||!keys(c,['id','requirement','argv','stdin','timeoutMs','expect'])||
      typeof c.id!=='string'||!/^[a-z0-9][a-z0-9-]{0,63}$/.test(c.id)||ids.has(c.id))throw Error('Invalid or duplicate case id');
    ids.add(c.id);
    if(!boundedText(c.requirement,1000)||!c.requirement.trim())throw Error('Every case needs a requirement');
    if(!Array.isArray(c.argv)||!c.argv.length||c.argv.length>50||!c.argv.every(x=>boundedText(x,8192)&&!x.includes('\0'))||!isAbsolute(c.argv[0]))throw Error('Use an absolute runner executable and bounded argv');
    if(own(c,'stdin')&&!boundedText(c.stdin,65536))throw Error('Invalid stdin');
    if(!Number.isInteger(c.timeoutMs)||c.timeoutMs<100||c.timeoutMs>120000)throw Error('Invalid case timeout');
    budget+=c.timeoutMs;
    const e=c.expect;
    if(!record(e)||!keys(e,['exitCode','stdout','stdoutJson','stderr'])||!Number.isInteger(e.exitCode)||e.exitCode<0||e.exitCode>255)throw Error('Expected explicit exitCode 0–255');
    if(own(e,'stdout')&&own(e,'stdoutJson'))throw Error('Choose one stdout assertion');
    if(own(e,'stdout')&&!boundedText(e.stdout,65536))throw Error('Invalid stdout assertion');
    if(own(e,'stderr')&&!boundedText(e.stderr,65536))throw Error('Invalid stderr assertion');
    if(own(e,'stdoutJson')&&(!finiteJson(e.stdoutJson)||!boundedText(JSON.stringify(e.stdoutJson),65536)))throw Error('JSON assertion too large or contains non-finite numbers');
  }
  if(budget>600000)throw Error('Total configured timeout exceeds ten minutes');
  return {cases:p.cases,digest:hash(bytes)};
}
function execute(root,c){
  const t=Date.now();
  const r=spawnSync(c.argv[0],c.argv.slice(1),{cwd:root,input:c.stdin??'',shell:false,timeout:c.timeoutMs,
    killSignal:'SIGKILL',maxBuffer:1024*1024,stdio:['pipe','pipe','pipe'],windowsHide:true});
  const evidence={id:c.id,scope:c.requirement,state:'inconclusive',durationMs:Date.now()-t,
    exitCode:r.status,signal:r.signal,errorCode:r.error?.code??null,
    inputDigest:hash(Buffer.from(c.stdin??'')),expectedDigest:hash(JSON.stringify(c.expect)),
    stdoutDigest:r.stdout?hash(r.stdout):null,stderrDigest:r.stderr?hash(r.stderr):null,mismatches:[]};
  if(r.error||r.signal||r.status===null)return evidence;
  const e=c.expect;
  if(r.status!==e.exitCode)evidence.mismatches.push({field:'exitCode',expected:e.exitCode,actual:r.status});
  if(own(e,'stdout')&&!r.stdout.equals(Buffer.from(e.stdout)))evidence.mismatches.push({field:'stdout',reason:'bytes-differ'});
  if(own(e,'stderr')&&!r.stderr.equals(Buffer.from(e.stderr)))evidence.mismatches.push({field:'stderr',reason:'bytes-differ'});
  if(own(e,'stdoutJson')){
    try{
      // fatal UTF-8 decoding, then strict structural JSON equality; no coercion.
      const decoded=new TextDecoder('utf-8',{fatal:true}).decode(r.stdout);
      const actual=JSON.parse(decoded);
      if(!finiteJson(actual))evidence.mismatches.push({field:'stdoutJson',reason:'unsupported-numeric-or-structural-range'});
      else if(!isDeepStrictEqual(actual,e.stdoutJson))evidence.mismatches.push({field:'stdoutJson',reason:'value-differs'});
    }catch{evidence.mismatches.push({field:'stdoutJson',reason:'invalid-json-or-utf8'});}
  }
  evidence.state=evidence.mismatches.length?'fail':'pass';
  return evidence;
}
export function runContracts({cwd=process.cwd(),base,head='HEAD',policyPath}={}){
  if(!base||!policyPath)throw Error('Contract requires --base and --policy');
  const root=realpathSync.native(rootOf(cwd)),path=realpathSync.native(policyPath);
  if(inside(root,path))throw Error('Acceptance contract must be outside checkout');
  const p=readContract(path),s=snapshot(root,{mode:'range',base,head});
  const {findings,limitations}=inspect(root,s);
  const out={schemaVersion:1,toolVersion:VERSION,kind:'acceptance-contract',verdict:'inconclusive',
    scope:'Observed behavior for these exact trusted cases, not proof of other inputs, requirements, or application correctness.',
    input:{base:s.baseSha,head:s.headSha,sha256:s.digest,policySha256:p.digest},checks:[],findings,limitations};
  const pending=c=>({id:c.id,scope:c.requirement,state:'not-run',mismatches:[]});
  const stable=()=>{try{
    const after=snapshot(root,{mode:'range',base:s.baseSha,head:s.headSha});
    return after.current===s.headSha&&after.digest===s.digest&&clean(root)&&readContract(path).digest===p.digest;
  }catch{return false;}};
  if(!stable()){
    out.limitations.push('Exact clean checkout and unchanged external contract required; no cases executed.');
    out.checks=p.cases.map(pending);return out;
  }
  for(let i=0;i<p.cases.length;i++){
    const c=p.cases[i],result=execute(root,c);out.checks.push(result);
    if(!stable()){
      out.limitations.push('Checkout or acceptance contract changed during execution; all case evidence invalidated.');
      for(const check of out.checks)check.state='inconclusive';
      out.checks.push(...p.cases.slice(i+1).map(pending));return out;
    }
  }
  if(out.checks.some(x=>x.state==='inconclusive'))out.limitations.push('At least one acceptance case did not finish with a normal exit.');
  out.verdict=out.checks.some(x=>x.state==='fail')?'failed':
    out.limitations.length?'inconclusive':out.findings.length?'review':'checks-passed';
  return out;
}
export function formatContracts(r){
  const out=['Lumi Verify | '+r.verdict.toUpperCase(),r.checks.length+' acceptance cases | '+r.input.head.slice(0,12)];
  for(const c of r.checks){
    out.push('['+c.state+'] '+c.id+' — '+JSON.stringify(c.scope));
    for(const m of c.mismatches)out.push('  '+m.field+': '+(m.reason||('expected '+m.expected+', got '+m.actual)));
  }
  for(const x of r.findings)out.push('[review] '+x.code+' '+JSON.stringify(x.path));
  for(const l of r.limitations)out.push('[unknown] '+JSON.stringify(l));
  return out.concat(r.scope).join('\n')+'\n';
}
