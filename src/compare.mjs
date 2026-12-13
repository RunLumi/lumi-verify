import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { clean, commit, rootOf, snapshot } from './git.mjs';
import { readPolicy, verify, VERSION } from './verify.mjs';

const stable=(root,sha)=>clean(root)&&commit(root,'HEAD')===sha;
export function classify(base,head){
  if(!['pass','fail'].includes(base)||!['pass','fail'].includes(head))return 'inconclusive';
  if(base==='pass'&&head==='fail')return 'regression-candidate';
  if(base==='fail'&&head==='pass')return 'improvement-candidate';
  if(head==='fail')return 'both-failed';
  return 'both-passed';
}

// Explicit, caller-provisioned clean workspaces. This does not isolate execution.
export function compare({baseDir,headDir,base,head,policyPath}={}){
  if(!baseDir||!headDir||!base||!head||!policyPath)throw Error('Compare requires --base-dir, --head-dir, --base, --head and --policy');
  const b=realpathSync(rootOf(baseDir)),h=realpathSync(rootOf(headDir));
  if(b===h)throw Error('Use distinct clean workspaces for base and head');
  const baseSha=commit(h,base),headSha=commit(h,head);
  if(commit(b,'HEAD')!==baseSha||commit(h,'HEAD')!==headSha||!clean(b)||!clean(h))throw Error('Both workspaces must be clean at the exact requested revisions');
  const path=realpathSync(resolve(policyPath));
  const policy=readPolicy(path);
  if(!policy.commands.length)throw Error('Comparison needs at least one configured command');
  const diff=snapshot(h,{mode:'range',base:baseSha,head:headSha});
  const left=verify({cwd:b,mode:'range',base:baseSha,head:baseSha,policyPath:path});
  const stillStable=()=>{try{return stable(b,baseSha)&&stable(h,headSha)&&readPolicy(path).digest===policy.digest;}catch{return false;}};
  let right=null;
  if(stillStable()&&left.input.policySha256===policy.digest){
    right=verify({cwd:h,mode:'range',base:baseSha,head:headSha,policyPath:path});
  }
  const valid=!!right&&stillStable()&&right.input.policySha256===policy.digest&&right.input.sha256===diff.digest;
  const checks=policy.commands.map(c=>{
    const a=left.checks.find(x=>x.id===c.id),z=right?.checks.find(x=>x.id===c.id);
    return {id:c.id,scope:c.scope,baseline:valid?a?.state||'not-run':'inconclusive',
      head:valid?z?.state||'not-run':'inconclusive',classification:valid?classify(a?.state,z?.state):'inconclusive',
      baselineEvidence:valid?a||null:null,headEvidence:valid?z||null:null};
  });
  const findings=valid?right.findings:[];
  const limitations=valid?[...left.limitations.map(x=>'Baseline: '+x),...right.limitations.map(x=>'Head: '+x)]:['Workspace or policy changed; comparison evidence invalidated.'];
  const verdict=!valid?'inconclusive':checks.some(x=>x.head==='fail')?'failed':
    limitations.length||checks.some(x=>x.classification==='inconclusive')?'inconclusive':
    findings.length?'review':'checks-passed';
  return {schemaVersion:1,toolVersion:VERSION,kind:'comparison',verdict,
    scope:'Same configured commands, not necessarily the same test suite, dependencies or environment. Candidate regressions require investigation.',
    input:{base:baseSha,head:headSha,sha256:diff.digest,policySha256:policy.digest},checks,findings,limitations};
}
export function formatComparison(r){
  const out=['Lumi Verify | '+r.verdict.toUpperCase(),'Base '+r.input.base.slice(0,12)+' → head '+r.input.head.slice(0,12)];
  for(const c of r.checks)out.push('['+c.classification+'] '+c.id+' ('+c.baseline+' → '+c.head+')');
  for(const f of r.findings)out.push('[review] '+f.code+' '+JSON.stringify(f.path));
  for(const l of r.limitations)out.push('[unknown] '+JSON.stringify(l));
  return out.concat(r.scope).join('\n')+'\n';
}
