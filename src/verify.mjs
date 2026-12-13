import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {hash,rootOf,snapshot,clean} from './git.mjs';
import {inspect} from './integrity.mjs';
export const VERSION='0.1.0-alpha.4';
export function readPolicy(path){
  const bytes=readFileSync(path);
  if(bytes.length>1000000)throw Error('Policy too large');
  const raw=JSON.parse(bytes),ids=new Set();
  if(!raw||raw.version!==1||!Array.isArray(raw.commands)||raw.commands.length>20)throw Error('Expected version 1 policy with up to 20 commands');
  for(const c of raw.commands){
    if(!c||typeof c.id!=='string'||!/^[a-z0-9-]{1,64}$/.test(c.id)||ids.has(c.id))throw Error('Invalid or duplicate command id');
    ids.add(c.id);
    if(!Array.isArray(c.argv)||!c.argv.length||c.argv.length>100||c.argv.some(s=>typeof s!=='string'||!s.length||s.includes('\0')))throw Error('Invalid command argv');
    if(!Number.isInteger(c.timeoutMs)||c.timeoutMs<100||c.timeoutMs>600000)throw Error('Invalid timeout');
    if(typeof c.scope!=='string'||!c.scope.trim())throw Error('Every command needs explicit scope');
  }
  return {commands:raw.commands,digest:hash(bytes)};
}
function runCommand(cwd,c){
  const start=Date.now();
  // NOT a sandbox. Run only trusted commands in a disposable least-privilege environment.
  const r=spawnSync(c.argv[0],c.argv.slice(1),{cwd,shell:false,timeout:c.timeoutMs,killSignal:'SIGKILL',maxBuffer:4*1024*1024,stdio:['ignore','pipe','pipe'],windowsHide:true});
  return {id:c.id,scope:c.scope,state:r.error||r.signal||r.status===null?'inconclusive':r.status===0?'pass':'fail',
    exitCode:r.status,signal:r.signal,errorCode:r.error?.code||null,durationMs:Date.now()-start,
    stdoutDigest:r.stdout?hash(r.stdout):null,stderrDigest:r.stderr?hash(r.stderr):null};
}
export function verify({cwd=process.cwd(),mode='working',base,head,policyPath}={}){
  const root=rootOf(cwd),snap=snapshot(root,{mode,base,head});
  const {findings,limitations}=inspect(root,snap),checks=[];
  const policy=policyPath?readPolicy(policyPath):null;
  if(policy?.commands.length){
    if(mode!=='range'||snap.current!==snap.headSha||!clean(root)){
      limitations.push('Commands require a clean checkout of the exact range head; none executed.');
      for(const c of policy.commands)checks.push({id:c.id,scope:c.scope,state:'not-run'});
    }else{
      let changed=false;
      for(const c of policy.commands){
        if(changed){checks.push({id:c.id,scope:c.scope,state:'not-run'});continue;}
        const r=runCommand(root,c);
        try{
          const after=snapshot(root,{mode,base:snap.baseSha,head:snap.headSha});
          changed=after.current!==snap.headSha||after.digest!==snap.digest||!clean(root);
        }catch{changed=true;}
        if(changed){
          limitations.push('Checkout changed during execution; evidence invalidated.');
          r.state='inconclusive';
          for(const prior of checks)if(prior.state==='pass')prior.state='inconclusive';
        }
        checks.push(r);
      }
    }
  }else limitations.push('No executable verification policy supplied; behavioral checks not run.');
  const after=snapshot(root,{mode,base:mode==='range'?snap.baseSha:undefined,head:mode==='range'?snap.headSha:undefined});
  let policyChanged=false;
  if(policy){try{policyChanged=readPolicy(policyPath).digest!==policy.digest;}catch{policyChanged=true;}}
  if(policyChanged){
    limitations.push('Verification policy changed during execution; evidence invalidated.');
    for(const check of checks)if(check.state==='pass'||check.state==='fail')check.state='inconclusive';
  }
  if(after.digest!==snap.digest||after.current!==snap.current){
    limitations.push('Inspected inputs changed during verification.');
    for(const check of checks)if(check.state==='pass')check.state='inconclusive';
  }
  const verdict=checks.some(x=>x.state==='fail')?'failed':limitations.length?'inconclusive':findings.length?'review':checks.length&&checks.every(x=>x.state==='pass')?'checks-passed':'inconclusive';
  return {schemaVersion:1,toolVersion:VERSION,verdict,scope:'Only listed checks; not proof of overall correctness.',
    input:{mode,base:snap.baseSha,head:snap.headSha,sha256:snap.digest,policySha256:policy?.digest??null,untrackedCount:snap.untracked.length,changedFiles:snap.changes},checks,findings,limitations};
}
export function statusCode(report,{advisory=false}={}){
  if(report.verdict==='failed')return 1;
  return advisory||report.verdict==='checks-passed'?0:2;
}
export function format(r){
  const out=['Lumi Verify | '+r.verdict.toUpperCase(),r.input.changedFiles.length+' changed files | '+r.input.sha256.slice(0,12)];
  for(const x of r.checks)out.push('['+x.state+'] '+x.id+' — '+JSON.stringify(x.scope));
  for(const x of r.findings)out.push('[review] '+x.code+' '+JSON.stringify(x.path)+' — '+x.message);
  for(const x of r.limitations)out.push('[unknown] '+JSON.stringify(x));
  out.push(r.scope);return out.join('\n')+'\n';
}
