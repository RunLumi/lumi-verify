import { readFileSync, lstatSync } from 'node:fs';
import { hash, rootOf, snapshot, git, filePatch, hunkLines } from './git.mjs';
import { VERSION } from './verify.mjs';

const statuses=['Killed','Survived','NoCoverage','Timeout','CompileError','RuntimeError','Ignored','Pending'];
const validPath=p=>typeof p==='string'&&p.length>0&&!p.includes('\\')&&!p.includes('\0')&&!p.includes(':')&&p.split('/').every(x=>x&&x!=='.'&&x!=='..');
const location=x=>x&&Number.isSafeInteger(x.line)&&x.line>0&&Number.isSafeInteger(x.column)&&x.column>0;
function overlaps(m,lines){
  const {start,end}=m.location;
  const last=end.line>start.line&&end.column===1?end.line-1:end.line;
  return lines.some(n=>n>=start.line&&n<=last);
}
// Imported report assessment, not mutation execution or attestation.
export function assessMutations({cwd=process.cwd(),base,head='HEAD',reportPath,requiredFiles}={}){
  if(!base||!reportPath)throw Error('Mutations requires --base and --report');
  return assessStryker({cwd,base,head,requiredFiles},readMutationReport(reportPath));
}
export function readMutationReport(reportPath){
  const stat=lstatSync(reportPath);
  if(!stat.isFile()||stat.size>32*1024*1024)throw Error('Mutation report must be a regular file <=32 MiB');
  const raw=readFileSync(reportPath);
  if(raw.length>32*1024*1024)throw Error('Mutation report exceeds 32 MiB');
  return {raw,report:JSON.parse(raw)};
}
export function assessStryker({cwd,base,head,requiredFiles},{raw,report}){
  if(!report||typeof report.schemaVersion!=='string'||!(/^[12](?:\.\d+){0,2}$/.test(report.schemaVersion))||!report.files||typeof report.files!=='object'||Array.isArray(report.files))throw Error('Unsupported mutation report format');
  const root=rootOf(cwd),snap=snapshot(root,{mode:'range',base,head});
  const changes=new Map(snap.changes.filter(x=>x.status!=='D').map(x=>[x.path,x]));
  const counts=Object.fromEntries(statuses.map(s=>[s,0]));
  const findings=[],fileCounts=Object.create(null),limitations=['Imported report provenance, execution and completeness are not verified; this is not a merge gate.'];
  const matched=[],seen=new Set();
  for(const [path,file] of Object.entries(report.files)){
    if(!validPath(path)||!file||typeof file.source!=='string'||!Array.isArray(file.mutants))throw Error('Invalid mutation file entry');
    if(!changes.has(path)||(requiredFiles&&!requiredFiles.includes(path)))continue;
    let source;
    try{source=git(root,['cat-file','blob',snap.headSha+':'+path],null);}catch{limitations.push('Cannot read head blob: '+path);continue;}
    if(hash(source)!==hash(Buffer.from(file.source))){limitations.push('Report source differs from head blob: '+path);continue;}
    const lines=hunkLines(filePatch(root,snap,path)).added.map(x=>x.line);
    matched.push(path);
    fileCounts[path]=Object.fromEntries(statuses.map(s=>[s,0]));
    for(const m of file.mutants){
      if(!m||typeof m.id!=='string'||!m.id||!statuses.includes(m.status)||!location(m.location?.start)||!location(m.location?.end))throw Error('Invalid mutant in '+path);
      const {start,end}=m.location;
      if(end.line<start.line||(end.line===start.line&&end.column<start.column))throw Error('Invalid mutant location');
      const key=JSON.stringify([path,m.id]);
      if(seen.has(key))throw Error('Duplicate mutant id in '+path);
      seen.add(key);
      if(!overlaps(m,lines))continue;
      counts[m.status]++;fileCounts[path][m.status]++;
      if(['Survived','NoCoverage','Timeout'].includes(m.status)&&findings.length<100){
        findings.push({code:m.status==='Timeout'?'MUTANT_TIMEOUT':'MUTANT_NOT_KILLED',path,id:m.id,line:start.line,status:m.status,mutatorName:typeof m.mutatorName==='string'?m.mutatorName.slice(0,100):null});
      }
    }
  }
  const omitted=[...changes.keys()].filter(p=>!matched.includes(p));
  const denominator=counts.Killed+counts.Survived+counts.NoCoverage+counts.Timeout;
  return {schemaVersion:1,toolVersion:VERSION,kind:'imported-mutation-report',verdict:'inconclusive',
    scope:'Only mutants overlapping added/modified lines in source-matching report entries; not independently executed.',
    input:{base:snap.baseSha,head:snap.headSha,sha256:snap.digest,reportSha256:hash(raw)},counts,
    score:{killedOnly:denominator?100*counts.Killed/denominator:null,strykerDetected:denominator?100*(counts.Killed+counts.Timeout)/denominator:null,denominator},
    matchedFiles:matched,unrepresentedChangedFiles:omitted,fileCounts,findings,limitations};
}
export function formatMutations(r){
  const score=r.score.killedOnly===null?'n/a':r.score.killedOnly.toFixed(1)+'%';
  const out=['Lumi Verify | IMPORTED MUTATION EVIDENCE','Changed-line killed-only score: '+score,'Counts: '+JSON.stringify(r.counts),r.matchedFiles.length+' matching changed files; '+r.unrepresentedChangedFiles.length+' unrepresented changes.'];
  for(const f of r.findings)out.push('[review] '+f.status+' '+JSON.stringify(f.path)+':'+f.line+' mutant '+JSON.stringify(f.id));
  for(const l of r.limitations)out.push('[unknown] '+JSON.stringify(l));
  return out.concat(r.scope).join('\n')+'\n';
}
