import {spawnSync} from 'node:child_process';
import {readFileSync,realpathSync,lstatSync,statSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,relative,isAbsolute,sep,dirname} from 'node:path';
import {hash,rootOf,snapshot,clean} from './git.mjs';
import {assessMutations} from './mutations.mjs';
import {VERSION} from './verify.mjs';

function inside(root,path){
  const r=relative(root,path);
  if(r===''||(!r.startsWith('..'+sep)&&r!=='..'&&!isAbsolute(r)))return true;
  // Filesystem identity also handles aliases of a checkout path. Do not rely
  // solely on drive spelling, separators, casing or short Windows path names.
  const target=statSync(root,{bigint:true});
  let current=path;
  while(true){
    const s=statSync(current,{bigint:true});
    if(target.ino!==0n&&target.dev===s.dev&&target.ino===s.ino)return true;
    const parent=dirname(current);if(parent===current)break;current=parent;
  }
  return false;
}
const safePath=p=>typeof p==='string'&&p.length<=1024&&!p.includes('\\')&&!p.includes(':')&&!p.includes('\0')&&p.split('/').every(x=>x&&x!=='.'&&x!=='..');
export function readMutationPolicy(path){
  if(!lstatSync(path).isFile()||lstatSync(path).size>1000000)throw Error('Invalid mutation policy file');
  const bytes=readFileSync(path),p=JSON.parse(bytes);
  if(!p||p.version!==1||!Array.isArray(p.argv)||p.argv.length<2||p.argv.length>100||p.argv.some(x=>typeof x!=='string'||!x.length||x.includes('\0')))throw Error('Invalid mutation command');
  if(!isAbsolute(p.argv[0]))throw Error('Use an absolute path to the trusted runner executable');
  if(p.argv.filter(x=>x==='{report}').length!==1||p.argv[0]==='{report}')throw Error('Command must include exactly one standalone {report} argument');
  if(!Number.isInteger(p.timeoutMs)||p.timeoutMs<100||p.timeoutMs>900000)throw Error('Mutation timeout must be 100–900000ms');
  if(!Number.isFinite(p.minKilledScore)||p.minKilledScore<1||p.minKilledScore>100)throw Error('minKilledScore must be 1–100');
  if(!Array.isArray(p.requiredFiles)||!p.requiredFiles.length||p.requiredFiles.length>500||!p.requiredFiles.every(safePath)||new Set(p.requiredFiles).size!==p.requiredFiles.length)throw Error('Explicit unique requiredFiles are required');
  return {...p,digest:hash(bytes)};
}
export function runMutation({cwd=process.cwd(),base,head='HEAD',policyPath}={}){
  if(!base||!policyPath)throw Error('mutation-run requires --base and --policy');
  const root=realpathSync.native(rootOf(cwd)),policyFile=realpathSync.native(policyPath);
  if(inside(root,policyFile))throw Error('Mutation policy must be outside the checkout');
  const policy=readMutationPolicy(policyFile),snap=snapshot(root,{mode:'range',base,head});
  const input={base:snap.baseSha,head:snap.headSha,sha256:snap.digest,policySha256:policy.digest};
  const scope='Observed trusted runner invocation and changed-line report assessment only; not sandboxed, signed or independent proof of test completeness.';
  const out={schemaVersion:1,toolVersion:VERSION,kind:'mutation-run',verdict:'inconclusive',scope,input,
    threshold:policy.minKilledScore,requiredFiles:policy.requiredFiles,execution:null,assessment:null,checks:[],findings:[],limitations:[]};
  const unknown=message=>{out.limitations.push(message);return out;};
  const changed=new Set(snap.changes.filter(x=>x.status!=='D').map(x=>x.path));
  if(policy.requiredFiles.some(x=>!changed.has(x)))return unknown('Every required file must appear as an added or modified path in the requested range.');
  if(snap.current!==snap.headSha||!clean(root))return unknown('Clean checkout of exact head required; runner not executed.');
  const tempParent=realpathSync.native(tmpdir());
  if(inside(root,tempParent))return unknown('Temporary report directory must be outside the checkout.');
  const temp=mkdtempSync(join(tempParent,'lumi-mutation-'));
  const report=join(temp,'mutation.json');
  try{
    const start=Date.now(),argv=policy.argv.map(x=>x==='{report}'?report:x);
    const result=spawnSync(argv[0],argv.slice(1),{cwd:root,shell:false,timeout:policy.timeoutMs,killSignal:'SIGKILL',
      maxBuffer:8*1024*1024,stdio:['ignore','pipe','pipe'],windowsHide:true});
    out.execution={exitCode:result.status,signal:result.signal,errorCode:result.error?.code||null,durationMs:Date.now()-start,
      stdoutDigest:result.stdout?hash(result.stdout):null,stderrDigest:result.stderr?hash(result.stderr):null};
    const stable=()=>{
      try{const after=snapshot(root,{mode:'range',base:snap.baseSha,head:snap.headSha});
        return after.current===snap.headSha&&after.digest===snap.digest&&clean(root)&&readMutationPolicy(policyFile).digest===policy.digest;
      }catch{return false;}
    };
    if(!stable())return unknown('Checkout or policy changed during execution; evidence invalidated.');
    if(result.error||result.signal||result.status!==0)return unknown('Mutation runner did not complete successfully; no quality verdict.');
    try{
      if(realpathSync.native(temp)!==temp||!lstatSync(report).isFile()||realpathSync.native(report)!==report)return unknown('Report is not a fresh regular file in the assigned directory.');
      out.assessment=assessMutations({cwd:root,base:snap.baseSha,head:snap.headSha,reportPath:report,requiredFiles:policy.requiredFiles});
    }catch{return unknown('Runner did not produce a readable supported report at the assigned fresh path.');}
    if(!stable()){out.assessment=null;return unknown('Checkout or policy changed during report inspection.');}
    const a=out.assessment;
    out.input.reportSha256=a.input.reportSha256;
    out.findings=a.findings;
    for(const path of policy.requiredFiles){
      const c=a.fileCounts[path];
      const n=c?c.Killed+c.Survived+c.NoCoverage+c.Timeout:0;
      const unresolved=!c||!n||c.Pending>0||c.RuntimeError>0||c.Timeout>0||c.CompileError>0||c.Ignored>0;
      const score=n?100*c.Killed/n:null;
      out.checks.push({id:'changed-line-mutation',path,score,threshold:policy.minKilledScore,counts:c||null,
        state:unresolved?'inconclusive':score<policy.minKilledScore?'fail':'pass'});
    }
    if(out.checks.some(x=>x.state==='inconclusive'))return unknown('At least one required file has missing, empty, ignored, timed-out or errored mutation evidence.');
    if(out.checks.some(x=>x.state==='fail')){out.verdict='failed';return out;}
    out.verdict='checks-passed';
    return out;
  }finally{
    // Do not follow a substituted directory symlink.
    try{rmSync(temp,{recursive:true,force:true});}catch{/* evidence is never elevated by cleanup */}
  }
}
export function formatMutationRun(r){
  const out=['Lumi Verify | '+r.verdict.toUpperCase(),'Mutation policy: '+r.threshold+'% killed-only per required file'];
  for(const c of r.checks)out.push('['+c.state+'] '+JSON.stringify(c.path)+' '+(c.score===null?'n/a':c.score.toFixed(1)+'%'));
  for(const l of r.limitations)out.push('[unknown] '+JSON.stringify(l));
  for(const f of r.findings.slice(0,10))out.push('[review] '+f.status+' '+JSON.stringify(f.path)+':'+f.line);
  return out.concat(r.scope).join('\n')+'\n';
}
