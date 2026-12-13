import {spawnSync} from 'node:child_process';
import {realpathSync,lstatSync,existsSync} from 'node:fs';
import {join,relative,sep} from 'node:path';
import {hash,rootOf,snapshot,clean,git} from './git.mjs';
import {discover} from './discover.mjs';
import {inside} from './trust-path.mjs';
import {VERSION} from './verify.mjs';

const integer=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
function parseGo(raw){
  const counts={passed:0,failed:0,skipped:0,packagePassed:0,packageFailed:0};
  const terminal=new Map();let malformed=0;
  for(const line of raw.toString('utf8').split(/\r?\n/)){
    if(!line.trim())continue;
    let e;try{e=JSON.parse(line);}catch{malformed++;continue;}
    if(!e||typeof e.Package!=='string')continue;
    if(['pass','fail','skip'].includes(e.Action)){
      const key=JSON.stringify([e.Package,e.Test??null]);
      terminal.set(key,e);
    }
  }
  for(const e of terminal.values()){
    if(typeof e.Test==='string'){
      if(e.Action==='pass')counts.passed++;
      else if(e.Action==='fail')counts.failed++;
      else counts.skipped++;
    }else if(e.Action==='pass')counts.packagePassed++;
    else if(e.Action==='fail')counts.packageFailed++;
  }
  return {counts,malformed};
}
function projectDir(root,name){
  if(typeof name!=='string'||name.includes('\0')||name.includes('\\')||name.includes(':')||name.startsWith('/')||name.split('/').includes('..'))throw Error('Select a repository-relative project directory');
  const p=realpathSync.native(join(root,name));
  if(!inside(root,p)||!lstatSync(p).isDirectory())throw Error('Project directory escapes the checkout');
  return p;
}
function nodeRunner(root,sha,project){
  // Only use explicit Node built-in test runner scripts for automatic
  // execution. npm lifecycle/shell scripts and arbitrary arguments require
  // an independently reviewed check policy.
  const p=JSON.parse(git(root,['cat-file','blob',sha+':'+project.manifest]));
  if(typeof p.scripts?.test!=='string'||p.scripts.test.trim()!=='node --test')return null;
  if(p.scripts.pretest||p.scripts.posttest)return null;
  return {argv:[process.execPath,'--test','--test-reporter=tap'],kind:'node-tap'};
}
function parseTap(raw){
  const text=raw.toString('utf8'),counts={passed:null,failed:null,skipped:null,todo:null,tests:null};
  for(const [key,label] of Object.entries({passed:'pass',failed:'fail',skipped:'skipped',todo:'todo',tests:'tests'})){
    const matches=[...text.matchAll(new RegExp('^# '+label+' ([0-9]+)\\s*$','gm'))];
    if(matches.length===1&&Number.isSafeInteger(Number(matches[0][1])))counts[key]=Number(matches[0][1]);
  }
  return counts;
}
export function testRun({cwd=process.cwd(),base,head='HEAD',project='.',runner,timeoutMs=120000,trustProject=false}={}){
  if(!trustProject)throw Error('Explicit --trust-project required: tests execute application code. Use doctor for read-only discovery.');
  if(!base)throw Error('test-run requires --base');
  if(!integer(timeoutMs,100,600000))throw Error('Timeout must be 100–600000ms');
  const root=realpathSync.native(rootOf(cwd)),s=snapshot(root,{mode:'range',base,head});
  const out={schemaVersion:1,toolVersion:VERSION,kind:'native-test-run',verdict:'inconclusive',
    scope:'Observed native test-runner result on the selected clean revision; not test completeness, a sandbox or an independent merge approval.',
    input:{base:s.baseSha,head:s.headSha,sha256:s.digest},project,runner:null,execution:null,counts:null,limitations:[]};
  const unknown=x=>{out.limitations.push(x);return out;};
  if(s.current!==s.headSha||!clean(root))return unknown('Exact clean head required; no tests executed.');
  const d=discover({cwd:root,head:s.headSha}),dir=projectDir(root,project);
  const rel=relative(root,dir).split(sep).join('/')||'.';
  const candidates=d.projects.filter(p=>p.directory===rel&&p.state==='candidate'&&['node','go'].includes(p.kind)&&(!runner||runner===p.kind));
  if(candidates.length!==1)return unknown('Select a unique supported Node or Go project with --project and --runner. Other stacks or custom scripts require a trusted gate policy.');
  const p=candidates[0];
  let command=p.kind==='node'?nodeRunner(root,s.headSha,p):{argv:['go','test','-json','-count=1','./...'],kind:'go-json'};
  if(!command)return unknown('Automatic Node execution only supports an exact node --test script without pre/post hooks; use a trusted check policy for custom commands.');
  out.runner=command.kind;
  const stable=()=>{try{const a=snapshot(root,{mode:'range',base:s.baseSha,head:s.headSha});return a.current===s.headSha&&a.digest===s.digest&&clean(root);}catch{return false;}};
  if(!stable())return unknown('Checkout changed before execution.');
  const start=Date.now();
  const env={...process.env};
  // Avoid ambient Node injection and Go flag overrides. This is not a complete
  // environment allowlist; trusted tests still inherit process credentials.
  delete env.NODE_OPTIONS;delete env.GOFLAGS;delete env.GOTESTFLAGS;
  // A separate native test run must not inherit Node's internal child-test
  // marker; otherwise node:test can skip all files and exit zero with no TAP.
  delete env.NODE_TEST_CONTEXT;
  if(p.kind==='go'){env.GOPROXY='off';env.GOSUMDB='off';env.GOTOOLCHAIN='local';}
  const r=spawnSync(command.argv[0],command.argv.slice(1),{cwd:dir,env,shell:false,timeout:timeoutMs,killSignal:'SIGKILL',maxBuffer:8*1024*1024,stdio:['ignore','pipe','pipe'],windowsHide:true});
  out.execution={exitCode:r.status,signal:r.signal,errorCode:r.error?.code??null,durationMs:Date.now()-start,stdoutDigest:r.stdout?hash(r.stdout):null,stderrDigest:r.stderr?hash(r.stderr):null};
  if(!stable()){out.executionInvalidated=true;return unknown('Checkout changed during execution; evidence invalidated.');}
  if(r.error||r.signal||r.status===null)return unknown('Native runner did not complete normally; inspect tool installation and execution budget.');
  const parsed=command.kind==='node-tap'?parseTap(r.stdout):parseGo(r.stdout);
  out.counts=command.kind==='node-tap'?parsed:parsed.counts;
  // Test result failure is useful even if the runner could not emit counts.
  if(r.status!==0){out.verdict='failed';out.limitations.push('Runner exited nonzero; may be a failing test, compilation failure or runner configuration error.');return out;}
  const n=out.counts;
  if(command.kind==='node-tap'){
    if(!Object.values(n).every(Number.isSafeInteger)||n.passed<1||n.failed!==0||n.tests!==n.passed+n.failed+n.skipped+n.todo)return unknown('Missing, inconsistent or zero-executed-test TAP summary.');
  }else{
    if(parsed.malformed||n.passed<1||n.failed!==0||n.packageFailed!==0||n.packagePassed<1)return unknown('Incomplete Go JSON evidence or no passing tests.');
  }
  if(n.skipped||n.todo)return unknown('One or more tests were skipped or marked todo; use an independently reviewed policy for accepted exclusions.');
  out.verdict='checks-passed';
  return out;
}
export function formatTestRun(r){
  const out=['Lumi Verify | '+r.verdict.toUpperCase(),'Native runner: '+(r.runner??'not-run')+' | head '+r.input.head.slice(0,12)];
  if(r.counts)out.push('Reported test counts: '+JSON.stringify(r.counts));
  if(r.execution)out.push('Exit '+r.execution.exitCode+' | '+r.execution.durationMs+' ms');
  return out.concat(r.limitations.map(x=>'[unknown] '+x),r.scope).join('\n')+'\n';
}
