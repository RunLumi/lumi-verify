import {spawnSync} from 'node:child_process';
import {readFileSync,lstatSync,realpathSync} from 'node:fs';
import {basename,dirname,extname,resolve} from 'node:path';
import {release as osRelease} from 'node:os';
import {hash,rootOf,commit,clean,git as gitExec} from './git.mjs';
import {inside} from './trust-path.mjs';
import {VERSION} from './verify.mjs';

const record=o=>o&&typeof o==='object'&&!Array.isArray(o);
const allowed=(o,keys)=>Object.keys(o).every(k=>keys.includes(k));
const integer=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;

function readRegularFile(path,maxBytes,label){
  const stat=lstatSync(path);
  if(!stat.isFile()||stat.size>maxBytes)throw Error(label+' must be a regular file no larger than '+maxBytes+' bytes');
  const real=realpathSync.native(path),bytes=readFileSync(real);
  if(bytes.length>maxBytes)throw Error(label+' is too large');
  return {path:real,bytes,digest:hash(bytes)};
}

function readProposal(path,roots){
  const proposal=readRegularFile(resolve(path),1024*1024,'Proposal');
  if(roots.some(root=>inside(root,proposal.path)))throw Error('Proposal must be outside both checkouts');
  let raw;
  try{raw=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(proposal.bytes));}catch{throw Error('Proposal must be valid UTF-8 JSON');}
  if(!record(raw)||!allowed(raw,['version','id','requirement','requirementSource','requirementReviewer','testFile'])||raw.version!==1||
    typeof raw.id!=='string'||!/^[a-z0-9][a-z0-9-]{0,63}$/.test(raw.id)||
    typeof raw.requirement!=='string'||!raw.requirement.trim()||Buffer.byteLength(raw.requirement,'utf8')>1000||
    typeof raw.requirementSource!=='string'||!raw.requirementSource.trim()||Buffer.byteLength(raw.requirementSource,'utf8')>1000||
    typeof raw.requirementReviewer!=='string'||!raw.requirementReviewer.trim()||Buffer.byteLength(raw.requirementReviewer,'utf8')>1000||
    typeof raw.testFile!=='string'||!raw.testFile.trim()||raw.testFile.includes('/')||raw.testFile.includes('\\')||raw.testFile.includes(':')||
    basename(raw.testFile)!==raw.testFile||extname(raw.testFile)!=='.mjs'){
    throw Error('Expected version 1 proposal with requirement, source, reviewer, and a sibling .mjs testFile');
  }
  const test=readRegularFile(resolve(dirname(proposal.path),raw.testFile),256*1024,'Proposal test');
  if(roots.some(root=>inside(root,test.path)))throw Error('Proposal test must be outside both checkouts');
  return {id:raw.id,requirement:raw.requirement,requirementSource:raw.requirementSource,requirementReviewer:raw.requirementReviewer,
    testName:raw.testFile,manifestPath:proposal.path,manifestDigest:proposal.digest,testPath:test.path,testDigest:test.digest};
}

function parseTap(bytes,testPath){
  let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{return null;}
  const topLevel=[...text.matchAll(/^# Subtest: (.+)\s*$/gm)].map(x=>x[1]);
  const testName=basename(testPath);
  if(topLevel.length!==1||topLevel[0]===testPath||topLevel[0].endsWith('/'+testName)||topLevel[0].endsWith('\\'+testName))return null;
  const counts={tests:null,passed:null,failed:null,skipped:null,todo:null,cancelled:null};
  for(const [key,label] of Object.entries({tests:'tests',passed:'pass',failed:'fail',skipped:'skipped',todo:'todo',cancelled:'cancelled'})){
    const matches=[...text.matchAll(new RegExp('^# '+label+' ([0-9]+)\\s*$','gm'))];
    if(matches.length!==1||!Number.isSafeInteger(Number(matches[0][1])))return null;
    counts[key]=Number(matches[0][1]);
  }
  if(counts.tests!==counts.passed+counts.failed+counts.skipped+counts.todo+counts.cancelled)return null;
  return counts;
}

function runOne(root,testPath,timeoutMs){
  const env={};
  for(const name of ['PATH','SystemRoot','WINDIR','TEMP','TMP','TMPDIR'])if(process.env[name])env[name]=process.env[name];
  env.LUMI_PROPOSAL_ROOT=root;
  const start=Date.now();
  const r=spawnSync(process.execPath,['--test','--test-reporter=tap',testPath],{
    cwd:root,env,shell:false,timeout:timeoutMs,killSignal:'SIGKILL',maxBuffer:1024*1024,
    stdio:['ignore','pipe','pipe'],windowsHide:true
  });
  const result={exitCode:r.status,signal:r.signal??null,errorCode:r.error?.code??null,durationMs:Date.now()-start,
    stdoutSha256:r.stdout?.length?hash(r.stdout):null,stderrSha256:r.stderr?.length?hash(r.stderr):null,counts:null,state:'inconclusive'};
  if(r.error||r.signal||r.status===null)return result;
  result.counts=parseTap(r.stdout??Buffer.alloc(0),testPath);
  if(!result.counts||result.counts.tests!==1||result.counts.skipped||result.counts.todo||result.counts.cancelled)return result;
  if(r.status===1&&result.counts.failed===1&&result.counts.passed===0)result.state='test-failed';
  else if(r.status===0&&result.counts.passed===1&&result.counts.failed===0)result.state='test-passed';
  return result;
}

export function regressionProposal({baseDir,fixedDir,base,fixed,proposalPath,timeoutMs=10000,trustProject=false}={}){
  if(!trustProject)throw Error('Explicit --trust-project required: proposal tests execute application code.');
  if(!baseDir||!fixedDir||!base||!fixed||!proposalPath)throw Error('Regression test requires --base-dir, --fixed-dir, --base, --fixed and --proposal');
  if(!integer(timeoutMs,100,30000))throw Error('Timeout must be 100–30000ms');
  const baseRoot=realpathSync.native(rootOf(baseDir)),fixedRoot=realpathSync.native(rootOf(fixedDir));
  if(baseRoot===fixedRoot)throw Error('Use distinct clean workspaces for the defective and fixed revisions');
  const baseSha=commit(baseRoot,base),fixedSha=commit(fixedRoot,fixed);
  if(baseSha===fixedSha)throw Error('Defective and fixed revisions must differ');
  try{
    commit(fixedRoot,baseSha);
    gitExec(fixedRoot,['merge-base','--is-ancestor',baseSha,fixedSha]);
  }catch{throw Error('The fixed revision must descend from the defective revision in the same Git history');}
  const proposal=readProposal(proposalPath,[baseRoot,fixedRoot]);
  const out={schemaVersion:1,toolVersion:VERSION,kind:'regression-test-proposal',verdict:'inconclusive',
    scope:'One caller-authored Node test, run on two exact revisions. Demonstrated test polarity is not proof of general correctness or an independent merge approval.',
    proposal:{id:proposal.id,requirement:proposal.requirement,requirementSource:proposal.requirementSource,requirementReviewer:proposal.requirementReviewer,
      manifestSha256:proposal.manifestDigest,testName:proposal.testName,testSha256:proposal.testDigest},
    input:{defective:baseSha,fixed:fixedSha,nodeVersion:process.version,platform:process.platform,architecture:process.arch,osRelease:osRelease(),timeoutMs},
    runs:{defective:null,fixed:null},limitations:[
      'The requirement source and reviewer are caller-declared; reviewer independence is not authenticated.',
      'Both proposal test and target code execute after explicit trust; this command is not a sandbox or network boundary.'
    ]};
  const stable=()=>{
    try{return commit(baseRoot,'HEAD')===baseSha&&commit(fixedRoot,'HEAD')===fixedSha&&clean(baseRoot)&&clean(fixedRoot)&&
      hash(readFileSync(proposal.manifestPath))===proposal.manifestDigest&&hash(readFileSync(proposal.testPath))===proposal.testDigest;}
    catch{return false;}
  };
  if(commit(baseRoot,'HEAD')!==baseSha||commit(fixedRoot,'HEAD')!==fixedSha||!clean(baseRoot)||!clean(fixedRoot)){
    out.limitations.push('Both workspaces must be clean at the exact requested commits; no test executed.');return out;
  }
  if(!stable()){out.limitations.push('Inputs changed before execution; no test executed.');return out;}
  out.runs.defective=runOne(baseRoot,proposal.testPath,timeoutMs);
  if(!stable()){
    out.runs.defective.state='inconclusive';out.executionInvalidated=true;
    out.limitations.push('A checkout or proposal file changed during the defective-revision run; evidence invalidated.');return out;
  }
  out.runs.fixed=runOne(fixedRoot,proposal.testPath,timeoutMs);
  if(!stable()){
    out.runs.defective.state='inconclusive';out.runs.fixed.state='inconclusive';out.executionInvalidated=true;
    out.limitations.push('A checkout or proposal file changed during the fixed-revision run; evidence invalidated.');return out;
  }
  if(out.runs.defective.state==='test-failed'&&out.runs.fixed.state==='test-passed')out.verdict='proposal-demonstrated';
  else if(out.runs.defective.state!=='inconclusive'&&out.runs.fixed.state!=='inconclusive')out.verdict='not-demonstrated';
  else out.limitations.push('The test runner did not produce one complete, unskipped TAP test on both revisions.');
  return out;
}

export function formatRegressionProposal(r){
  const out=['Lumi Verify | '+r.verdict.toUpperCase(),
    'Proposal '+JSON.stringify(r.proposal.id)+' | Node '+r.input.nodeVersion,
    'Defective '+r.input.defective.slice(0,12)+' → fixed '+r.input.fixed.slice(0,12),
    'Requirement: '+JSON.stringify(r.proposal.requirement),
    'Source: '+JSON.stringify(r.proposal.requirementSource),
    'Reviewer: '+JSON.stringify(r.proposal.requirementReviewer)];
  for(const [side,x] of Object.entries(r.runs))if(x)out.push('['+x.state+'] '+side+' | exit '+x.exitCode+' | '+x.durationMs+' ms'+(x.counts?' | '+JSON.stringify(x.counts):''));
  for(const x of r.limitations)out.push('[unknown] '+JSON.stringify(x));
  return out.concat(r.scope).join('\n')+'\n';
}

export function regressionProposalStatus(r){
  return r.verdict==='proposal-demonstrated'?0:r.verdict==='not-demonstrated'?1:2;
}
