// Aggregate independently adjudicated, frozen pairs. Never infer ground truth from exit codes.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

function median(values){
  const a=values.sort((a,b)=>a-b),m=Math.floor(a.length/2);
  return !a.length?null:a.length%2?a[m]:(a[m-1]+a[m])/2;
}
const sha256=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const nonempty=value=>typeof value==='string'&&value.trim().length>0;

function validComparison(row){
  const c=row?.comparison;
  const prReview=c?.input_mode==='pr-review';
  const issueTriage=c?.input_mode==='issue-triage';
  const bugIntroduction=c?.change_role==='bug-introduction';
  const issueReported=c?.change_role==='issue-reported-defect';
  const cleanChange=c?.change_role==='clean-change';
  const nondefectIssue=c?.change_role==='nondefect-issue';
  const roleMatchesLabel=row?.label==='defect'
    ? (prReview&&bugIntroduction)||(issueTriage&&issueReported)
    : (prReview&&cleanChange)||(issueTriage&&nondefectIssue);
  const roleIdentityMatches=issueReported
    ? c.base_sha===null&&c.patch_sha256===null&&c.source_kind==='issue'&&/^https:\/\/\S+\/issues\/\d+(?:[?#]\S*)?$/.test(row.source||'')
    : prReview&&['pull-request','commit'].includes(c?.source_kind)&&
      /^[a-f0-9]{40}$/.test(c?.base_sha||'')&&c.base_sha!==c.head_sha&&sha256(c?.patch_sha256);
  const cleanIssueIdentity=nondefectIssue&&issueTriage&&c.base_sha===null&&c.patch_sha256===null&&
    c.source_kind==='issue'&&/^https:\/\/\S+\/issues\/\d+(?:[?#]\S*)?$/.test(row.source||'');
  return c&&(prReview||issueTriage)&&/^[a-f0-9]{40}$/.test(c.head_sha||'')&&
    c.head_sha===row.sha&&roleMatchesLabel&&(roleIdentityMatches||cleanIssueIdentity)&&
    sha256(c.input_sha256)&&sha256(c.budget_sha256)&&
    sha256(c.environment_profile_sha256);
}

function validObservation(row,observation){
  const c=row.comparison;
  return observation&&['detected','clear','unknown'].includes(observation.result)&&
    Number.isSafeInteger(observation.ms)&&observation.ms>0&&
    (observation.tokens===null||(Number.isSafeInteger(observation.tokens)&&observation.tokens>=0))&&
    observation.revision_sha===c.head_sha&&
    observation.input_sha256===c.input_sha256&&
    observation.budget_sha256===c.budget_sha256&&
    observation.environment_profile_sha256===c.environment_profile_sha256&&
    observation.labels_visible===false&&observation.fixing_test_visible===false&&
    nonempty(observation.tool_version)&&nonempty(observation.evidence_ref)&&
    sha256(observation.config_sha256)&&sha256(observation.environment_sha256)&&
    sha256(observation.artifact_sha256);
}

export function score(rows){
  if(!Array.isArray(rows)||!rows.length)throw Error('Expected paired cases');
  const ids=new Set(),revisions=new Set(),splits=new Map(),inputModes=new Set();
  let sharedBudget=null,sharedEnvironmentProfile=null;
  for(const r of rows){
    if(!r||!['defect','clean'].includes(r.label)||!['train','holdout'].includes(r.split)||
       ![r.id,r.repo,r.runtime,r.source].every(x=>typeof x==='string'&&x.trim())||
       !/^[a-f0-9]{40}$/.test(r.sha)||!validComparison(r))
      throw Error('Missing, duplicate, leaked or unbound case');
    const revisionKey=r.comparison.input_mode==='issue-triage'
      ? `${r.repo}@${r.sha}@${r.comparison.input_sha256}`
      : `${r.repo}@${r.sha}`;
    if(ids.has(r.id)||revisions.has(revisionKey)||(splits.has(r.repo)&&splits.get(r.repo)!==r.split))
      throw Error('Missing, duplicate, leaked or unbound case');
    ids.add(r.id);revisions.add(revisionKey);splits.set(r.repo,r.split);
    inputModes.add(r.comparison.input_mode);
    if(sharedBudget===null)sharedBudget=r.comparison.budget_sha256;
    else if(sharedBudget!==r.comparison.budget_sha256)throw Error('Mismatched score budgets');
    if(sharedEnvironmentProfile===null)sharedEnvironmentProfile=r.comparison.environment_profile_sha256;
    else if(sharedEnvironmentProfile!==r.comparison.environment_profile_sha256)throw Error('Mismatched score environments');
    for(const key of ['ci','agent','lumi']){
      const v=r[key];
      if(!validObservation(r,v))throw Error('Incomplete or mismatched observation evidence');
    }
  }
  if(inputModes.size!==1)throw Error('Mixed input modes');
  for(const r of rows){
    if(r.label==='clean'){
      if(!rows.some(d=>d.label==='defect'&&d.id===r.match&&r.repo===d.repo&&r.runtime===d.runtime&&
          r.comparison.input_mode===d.comparison.input_mode))
        throw Error('Unmatched control');
    }else if(rows.filter(c=>c.label==='clean'&&c.match===r.id&&c.comparison.input_mode===r.comparison.input_mode).length<2)
      throw Error('Missing controls');
  }
  const group=cases=>{
    const defects=cases.filter(r=>r.label==='defect'),clean=cases.filter(r=>r.label==='clean');
    const summary={defects:defects.length,clean:clean.length};
    for(const key of ['ci','agent','lumi']){
      const count=(a,result)=>a.filter(r=>r[key].result===result).length;
      summary[key]={caught:count(defects,'detected'),falseBlocks:count(clean,'detected'),
        unknownDefects:count(defects,'unknown'),unknownClean:count(clean,'unknown'),
        medianMs:median(cases.map(r=>r[key].ms)),medianTokens:median(cases.map(r=>r[key].tokens).filter(x=>x!==null)),
        missingTokens:cases.filter(r=>r[key].tokens===null).length};
    }
    summary.incremental=defects.filter(r=>r.lumi.result==='detected'&&r.agent.result==='clear'&&r.ci.result==='clear').length;
    summary.relativeGain=summary.agent.caught?summary.lumi.caught/summary.agent.caught-1:null;
    summary.medianOverhead=median(cases.map(r=>r.lumi.ms/r.agent.ms-1));
    return summary;
  };
  return {scope:'Submitted outcomes and identity declarations only. Authentication, independent review, eligibility and freeze must be verified separately.',
    train:group(rows.filter(r=>r.split==='train')),holdout:group(rows.filter(r=>r.split==='holdout'))};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  console.log(JSON.stringify(score(JSON.parse(readFileSync(process.argv[2],'utf8'))),null,2));
