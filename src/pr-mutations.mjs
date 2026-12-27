import {hash,snapshot} from './git.mjs';
import {readMutationReport,assessStryker} from './mutations.mjs';
import {planAt} from './auto/plan.mjs';
import {VERSION} from './verify.mjs';

// PR advice only. The mutation-run gate continues to accept its own fresh
// Stryker report. Never use a proposed suite as evidence for the submitted one.
export function prMutations({cwd,base,head,reportPath}){
  const data=readMutationReport(reportPath);
  const {report:r,raw}=data;
  if(r?.kind!=='mutation-experiment')return assessStryker({cwd,base,head},data);
  if(r.schemaVersion!==1||!['measure','improve'].includes(r.mode)||r.advisory!==true||
     r.input?.base!==base||r.input?.head!==head||!Number.isInteger(r.limit)||r.limit<1||r.limit>50||
     !(r.input.file===null||typeof r.input.file==='string'&&r.input.file.length>0)||
     !Array.isArray(r.mutants)||!r.mutants.length||!Array.isArray(r.issues)||
     !Number.isSafeInteger(r.baseline?.passed)||r.baseline.passed<1||
     !Number.isSafeInteger(r.baseline.skipped)||r.baseline.skipped<0||
     !/^[0-9a-f]{64}$/.test(r.baseline.inventory))throw Error('Expected a measured Lumi report for this merge base and head');
  const snap=snapshot(cwd,{mode:'range',base,head});
  const p=planAt(cwd,{file:r.input.file,limit:r.limit},base,head);
  if(!p.runner||r.runner?.name!==p.runner.name||r.eligible!==p.total||r.mutants.length!==p.sample.length)
    throw Error('Mutation sample does not match the PR');
  const counts={Killed:0,Survived:0,NoCoverage:0,Unknown:0,NotRun:0};
  const statuses=new Map([['killed','Killed'],['survived','Survived'],['unknown','Unknown'],['not-run','NotRun']]);
  const findings=[],matched=new Set();
  for(const [i,{offset,...site}] of p.sample.entries()){
    const row=r.mutants[i],status=statuses.get(row?.status);
    if(!status||Object.keys(site).some(key=>site[key]!==row[key])||
       (status==='Survived'&&row.failedAssertions!==0)||
       (status==='Killed'&&!(Number.isSafeInteger(row.failedAssertions)&&row.failedAssertions>0)))
      throw Error('Invalid mutation site or outcome');
    counts[status]++;
    matched.add(site.path);
    if(status==='Survived')findings.push({code:'MUTANT_NOT_KILLED',path:site.path,id:site.id,line:site.line,status});
  }
  for(const key of Object.keys(counts)){
    if(key!=='NoCoverage'&&r.before?.[key[0].toLowerCase()+key.slice(1)]!==counts[key])
      throw Error('Inconsistent mutation counts');
  }
  const limitations=['Untrusted Lumi import. Only the submitted suite counts. Execution and completeness are unverified.'];
  if(p.sample.length<p.total||r.input.file||p.omitted.length)limitations.push('Limited mutation selection or omitted source files.');
  if(r.issues.length||r.baseline.skipped||counts.Unknown||counts.NotRun)limitations.push('Report includes issues, skipped tests or unknown outcomes. Inspect the original.');
  return {schemaVersion:1,toolVersion:VERSION,kind:'imported-lumi-experiment',verdict:'inconclusive',
    scope:'Changed sites recomputed against Git. Test execution is reported only.',
    input:{base,head,sha256:snap.digest,reportSha256:hash(raw)},counts,eligible:p.total,
    matchedFiles:[...matched],unrepresentedChangedFiles:snap.changes.filter(x=>x.status!=='D'&&!matched.has(x.path)).map(x=>x.path),
    findings,limitations};
}
