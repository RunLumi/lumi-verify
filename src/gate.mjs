import {readFileSync,lstatSync,realpathSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {hash,rootOf,snapshot,clean} from './git.mjs';
import {inside} from './trust-path.mjs';
import {inspect} from './integrity.mjs';
import {verify,readPolicy,VERSION} from './verify.mjs';
import {runContracts,readContract} from './contracts.mjs';
import {runProperties,readPropertyPolicy} from './property.mjs';
import {runMutation,readMutationPolicy} from './mutation-run.mjs';
const engines={check:{read:readPolicy,run:o=>verify({...o,mode:'range'})},contract:{read:readContract,run:runContracts},property:{read:readPropertyPolicy,run:runProperties},mutation:{read:readMutationPolicy,run:runMutation}};
const only=(o,ks)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>ks.includes(k));
function bytes(path){
  const stat=lstatSync(path);
  if(!stat.isFile()||stat.size>1000000)throw Error('Gate inputs must be regular files <= 1 MB');
  const data=readFileSync(path);if(data.length>1000000)throw Error('Gate input exceeds 1 MB');return data;
}
function external(root,path){
  const canonical=realpathSync.native(path);
  if(inside(root,canonical))throw Error('Gate and all stage policies must be outside the checkout');
  return canonical;
}
export function readGate(root,policyPath){
  const path=external(root,policyPath),raw=bytes(path),p=JSON.parse(raw),ids=new Set();
  if(!only(p,['version','stages'])||p.version!==1||!Array.isArray(p.stages)||!p.stages.length||p.stages.length>8)throw Error('Expected version 1 gate with 1–8 required stages');
  const stages=p.stages.map(s=>{
    if(!only(s,['id','kind','policy','sha256'])||typeof s.id!=='string'||!/^[a-z0-9][a-z0-9-]{0,63}$/.test(s.id)||ids.has(s.id)||!Object.hasOwn(engines,s.kind)||typeof s.policy!=='string'||!s.policy||s.policy.includes('\0')||s.policy.length>4096)throw Error('Invalid or duplicate gate stage');
    ids.add(s.id);
    const file=external(root,resolve(dirname(path),s.policy)),digest=hash(bytes(file));
    if(s.sha256!==undefined&&s.sha256!==digest)throw Error('Pinned stage policy digest mismatch: '+s.id);
    const policy=engines[s.kind].read(file);
    if(policy.digest!==digest)throw Error('Stage policy changed during validation: '+s.id);
    if(s.kind==='check'&&!policy.commands.length)throw Error('Command stage must contain checks: '+s.id);
    return {id:s.id,kind:s.kind,file,digest};
  });
  return {path,digest:hash(raw),stages};
}
export function runGate({cwd=process.cwd(),base,head='HEAD',policyPath}={}){
  if(!base||!policyPath)throw Error('Gate requires --base and --policy');
  const root=realpathSync.native(rootOf(cwd)),g=readGate(root,policyPath),s=snapshot(root,{mode:'range',base,head});
  const {findings,limitations}=inspect(root,s);
  const pending=stage=>({id:stage.id,kind:stage.kind,policySha256:stage.digest,verdict:'not-run',report:null});
  const out={schemaVersion:1,toolVersion:VERSION,kind:'verification-gate',verdict:'inconclusive',scope:'All required configured stages on one revision; not an attestation, sandbox or proof of overall correctness.',
    input:{base:s.baseSha,head:s.headSha,sha256:s.digest,policySha256:g.digest},stages:g.stages.map(pending),findings,limitations};
  const stable=()=>{try{
    const after=snapshot(root,{mode:'range',base:s.baseSha,head:s.headSha});
    return after.current===s.headSha&&after.digest===s.digest&&clean(root)&&external(root,g.path)===g.path&&hash(bytes(g.path))===g.digest&&g.stages.every(x=>external(root,x.file)===x.file&&hash(bytes(x.file))===x.digest);
  }catch{return false;}};
  const invalidate=()=>{
    out.limitations.push('Checkout, gate or stage policy changed; composite evidence invalidated.');
    for(const stage of out.stages)if(stage.verdict!=='not-run'){stage.verdict='inconclusive';stage.report=null;}
    out.verdict='inconclusive';out.evidenceInvalidated=true;return out;
  };
  if(!stable()){out.limitations.push('Exact clean head and unchanged external policies required; no stages executed.');return out;}
  for(let i=0;i<g.stages.length;i++){
    const stage=g.stages[i];
    if(!stable())return invalidate();
    try{
      const report=engines[stage.kind].run({cwd:root,base:s.baseSha,head:s.headSha,policyPath:stage.file});
      const matches=report.input?.base===s.baseSha&&report.input?.head===s.headSha&&report.input?.sha256===s.digest&&report.input?.policySha256===stage.digest;
      if(!matches||!['checks-passed','failed','inconclusive','review'].includes(report.verdict)){
        out.stages[i]={...pending(stage),verdict:'inconclusive'};out.limitations.push('Stage evidence identity or verdict invalid: '+stage.id);
      }else out.stages[i]={...pending(stage),verdict:report.verdict,report};
    }catch{
      out.stages[i]={...pending(stage),verdict:'inconclusive'};out.limitations.push('Stage execution error: '+stage.id);
    }
    if(!stable())return invalidate();
  }
  const states=out.stages.map(x=>x.verdict);
  out.verdict=states.includes('failed')?'failed':states.includes('inconclusive')||states.includes('not-run')||out.limitations.length?'inconclusive':states.includes('review')||out.findings.length?'review':states.every(x=>x==='checks-passed')?'checks-passed':'inconclusive';
  return out;
}
export function formatGate(r){
  const out=['Lumi Verify | '+r.verdict.toUpperCase(),r.stages.filter(s=>s.verdict==='checks-passed').length+'/'+r.stages.length+' required stages passed | head '+r.input.head.slice(0,12)];
  for(const s of r.stages){
    out.push('['+s.verdict+'] '+s.id+' ('+s.kind+')');
    if(s.report?.counterexample)out.push('  Counterexample: '+JSON.stringify(s.report.counterexample.input));
    for(const c of (s.report?.checks||[]).filter(c=>c.state==='fail'||c.state==='inconclusive').slice(0,5))out.push('  '+c.state+' '+JSON.stringify(c.path??c.id));
    for(const l of (s.report?.limitations||[]).slice(0,3))out.push('  [unknown] '+JSON.stringify(l));
  }
  for(const x of r.findings.slice(0,12))out.push('[review] '+x.code+' '+JSON.stringify(x.path));
  return out.concat(r.limitations.map(l=>'[unknown] '+JSON.stringify(l)),r.scope).join('\n')+'\n';
}
