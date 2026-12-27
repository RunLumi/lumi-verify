import {git,rootOf,commit} from './git.mjs';
import {plan,formatPlan} from './plan.mjs';
import {nextCheck,cueText,brief} from './next-check.mjs';
import {VERSION} from './verify.mjs';

// No fetch, no guessed upstream tracking branch (often the feature branch).
// A missing local integration ref is explicitly unknown.
export function chooseBase(root,explicit){
  const candidates=explicit?[explicit]:['refs/remotes/origin/HEAD','refs/remotes/origin/main','refs/remotes/origin/master','refs/heads/main','refs/heads/master'];
  for(const ref of candidates){
    let target;
    try{target=commit(root,ref);}catch(e){if(explicit)throw e;continue;}
    try{
      const sha=git(root,['merge-base',target,'HEAD']).trim();
      if(!/^[0-9a-f]{40}(?:[0-9a-f]{24})?$/.test(sha))throw Error('Invalid merge base');
      return {ref,sha,target};
    }catch(e){if(explicit)throw e;}
  }
  return null;
}
export function review({cwd=process.cwd(),base}={}){
  const root=rootOf(cwd),head=commit(root,'HEAD'),selected=chooseBase(root,base);
  const branch=selected?plan({cwd:root,mode:'range',base:selected.sha,head}):null;
  const working=plan({cwd:root,mode:'working'});
  const findings=[],seen=new Set();
  for(const [scope,p] of [['committed',branch],['working',working]]){
    for(const f of p?.findings??[]){
      const key=JSON.stringify([f.code,f.path,f.lines]);
      if(!seen.has(key)){seen.add(key);findings.push({...f,scope});}
    }
  }
  const all=[...(branch?.items??[]),...working.items];
  const limitations=['Integration refs are local and may be stale; no remote fetch. Committed and working scopes are separate; findings may describe earlier changes already repaired in the working tree.'];
  if(!selected)limitations.push('No local integration base found; committed changes not inspected. Use --base REF.');
  if(commit(root,'HEAD')!==head||working.input.base!==head)limitations.push('HEAD changed while reviewing; rerun.');
  const pending=nextCheck(working),prior=branch&&nextCheck(branch);
  const changedAgain=prior&&working.items.some(item=>item.path===prior.path);
  const cue=pending?{...pending,scope:'working'}:prior&&!changedAgain?{...prior,scope:'committed'}:null;
  return {schemaVersion:1,toolVersion:VERSION,kind:'development-review',verdict:'inconclusive',
    scope:'Advisory review only; no project tests executed and no merge approval.',
    input:{head,base:selected?.sha??null,baseRef:selected?.ref??null,baseTarget:selected?.target??null},
    summary:{committedPaths:branch?.items.length??null,workingPaths:working.items.length,distinctPaths:new Set(all.map(x=>x.path)).size,
      highPriorityPaths:new Set(all.filter(x=>x.priority==='high').map(x=>x.path)).size,reviewSignals:findings.length},
    committed:branch,working,findings,nextCheck:cue,limitations};
}
export function formatReview(r,compact=false){
  const out=['Lumi Verify | DEVELOPMENT REVIEW',
    r.summary.distinctPaths+' distinct changed paths | '+r.summary.highPriorityPaths+' high-priority | '+r.summary.reviewSignals+' review signals',
    r.input.baseRef?'Committed changes relative to '+JSON.stringify(r.input.baseRef)+' ('+r.input.base.slice(0,12)+')':'Committed changes: unknown'];
  if(r.nextCheck)out.push('Check first ['+r.nextCheck.scope+'] '+cueText(compact?brief(r).nextCheck:r.nextCheck));
  if(compact)return out.concat(r.scope,brief(r).notice).join('\n')+'\n';
  if(r.committed)out.push(formatPlan(r.committed).trimEnd());
  out.push('Working changes relative to HEAD',formatPlan(r.working).trimEnd());
  return out.concat(r.limitations.map(x=>'[unknown] '+x),r.scope).join('\n')+'\n';
}
