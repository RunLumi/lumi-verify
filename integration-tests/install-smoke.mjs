// Exercise the packed product through npm's actual bin shim, not source imports.
// Synthetic, disposable fixture only. No registry, external packages or global installs.
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync,rmSync,realpathSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {performance} from 'node:perf_hooks';

const source=fileURLToPath(new URL('..',import.meta.url));
const npmCli=process.env.npm_execpath;
if(!npmCli)throw Error('Run npm run smoke:install');
const dir=mkdtempSync(join(realpathSync.native(tmpdir()),'lumi-install-'));
const cwd=join(dir,'developer project'),marker=join(dir,'test-executed');
const timings={};
const env={...process.env,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:join(dir,'gitconfig'),
  LUMI_SMOKE_MARKER:marker,npm_config_offline:'true',npm_config_audit:'false',npm_config_fund:'false'};
for(const k of ['GIT_DIR','GIT_WORK_TREE','GIT_INDEX_FILE','GIT_COMMON_DIR','GIT_CONFIG_COUNT','NODE_OPTIONS','NODE_TEST_CONTEXT'])delete env[k];
function run(exe,args,where=cwd,expected=0,input){
  const r=spawnSync(exe,args,{cwd:where,env,input,encoding:'utf8',timeout:120000,maxBuffer:8*1024*1024,windowsHide:true});
  if(r.error||r.signal||r.status!==expected)throw Error(JSON.stringify({exe,args,expected,status:r.status,signal:r.signal,error:r.error?.message,stdout:r.stdout,stderr:r.stderr}));
  return r;
}
const npm=(args,where=cwd,expected=0)=>run(process.execPath,[npmCli,...args],where,expected);
const git=(...args)=>run('git',args).stdout.trim();
const lumi=(args=[],status=0)=>npm(['run','--silent','lumi','--',...args],cwd,status);
const json=(args,status=0)=>JSON.parse(lumi(args,status).stdout);
const timed=(label,fn)=>{const start=performance.now(),r=fn();timings[label]=Math.round(performance.now()-start);return r;};
try{
  writeFileSync(env.GIT_CONFIG_GLOBAL,'');
  mkdirSync(cwd);
  const pack=timed('packMs',()=>JSON.parse(npm(['pack','--json','--ignore-scripts','--pack-destination',dir],source).stdout));
  assert.equal(pack.length,1);assert.ok(pack[0].files.some(x=>x.path==='bin/lumi-verify.mjs'));
  assert.ok(pack[0].files.some(x=>x.path==='src/test-run.mjs'));
  assert.ok(!pack[0].files.some(x=>x.path.includes("/node_modules/")),"Do not bundle optional dependencies");
  const tarball=resolve(dir,pack[0].filename);
  assert.ok(existsSync(tarball));
  writeFileSync(join(cwd,'package.json'),JSON.stringify({name:'lumi-install-fixture',private:true,type:'module',
    scripts:{test:'node --test',lumi:'lumi-verify','fixture-commit':'git commit'}},null,2)+'\n');
  writeFileSync(join(cwd,'.gitignore'),'node_modules/\n');
  const logic=join(cwd,'payment.mjs'),good='export function add(a,b){return a+b;}\n',bad='export function add(a,b){return a-b;}\n';
  writeFileSync(logic,good);
  writeFileSync(join(cwd,'payment.test.mjs'),
    'import test from "node:test";import assert from "node:assert/strict";import {writeFileSync} from "node:fs";import {add} from "./payment.mjs";test("sum",()=>{if(process.env.LUMI_SMOKE_MARKER)writeFileSync(process.env.LUMI_SMOKE_MARKER,"ran");assert.equal(add(2,2),4);});\n');
  timed('installMs',()=>npm(['install','--save-dev','--save-exact','--package-lock=false','--ignore-scripts','--offline','--no-audit','--no-fund',tarball]));
  assert.equal(lumi(['--version']).stdout.trim(),pack[0].version);
  git('init','-q','-b','main','--template=');git('config','user.name','Lumi Install Smoke');git('config','user.email','test@example.invalid');git('config','commit.gpgsign','false');git('config','core.autocrlf','false');
  git('add','.');git('commit','-qm','baseline');const base=git('rev-parse','HEAD');
  const mutations=json(['mutate','--json'],2);
  assert.equal(mutations.mode,'plan');
  assert.equal(mutations.runner.name,'node');
  assert.equal(mutations.mutants[0].from,'+');
  assert.equal(existsSync(marker),false);
  const measured=json(['mutate','--trust-project','--json']);
  assert.equal(measured.before.killed,1);
  assert.equal(measured.baseline.passed,1);
  assert.equal(existsSync(marker),false);
  const discovery=json(['doctor','--json']);assert.equal(discovery.projects.find(p=>p.directory==='.'&&p.kind==='node')?.state,'candidate');
  writeFileSync(logic,bad);
  const first=timed('firstReviewMs',()=>lumi());
  assert.match(first.stdout,/WHAT TO VERIFY/);assert.match(first.stdout,/payment\.mjs/);
  const advice=json(['review','--brief','--json']);
  assert.equal(advice.compact,true);
  assert.equal(advice.verdict,'inconclusive');
  assert.equal(advice.summary.workingPaths,1);
  const plan=json(['plan','--json']);
  assert.equal(plan.verdict,'inconclusive');assert.ok(plan.items.some(p=>p.path==='payment.mjs'&&p.testCandidates.includes('payment.test.mjs')));
  assert.equal(existsSync(marker),false,'read-only commands must not run tests');
  lumi(['test-run','--base',base,'--json'],3);
  const dirty=json(['test-run','--base',base,'--trust-project','--json'],2);
  assert.equal(dirty.execution,null);assert.equal(existsSync(marker),false);
  lumi(['init','--git']);const hookDir=join(cwd,'.git','hooks');
  const pre=join(hookDir,'pre-commit'),push=join(hookDir,'pre-push');
  assert.ok(existsSync(pre)&&existsSync(push));
  git('add','payment.mjs');
  const commit=npm(['run','--silent','fixture-commit','--','-qm','regression']);
  assert.match(commit.stdout+commit.stderr,/Lumi Verify/i,'actual Git pre-commit hook ran via installed bin');
  const failure=timed('failingNativeRunMs',()=>json(['test-run','--base',base,'--trust-project','--json'],1));
  assert.equal(failure.verdict,'failed');assert.equal(failure.counts.failed,1);assert.equal(existsSync(marker),true);
  rmSync(marker);
  writeFileSync(logic,good);git('add','payment.mjs');npm(['run','--silent','fixture-commit','--','-qm','repair']);
  const pass=timed('passingNativeRunMs',()=>json(['test-run','--base',base,'--trust-project','--json']));
  assert.equal(pass.verdict,'checks-passed');assert.equal(pass.counts.passed,1);assert.equal(existsSync(marker),true);
  lumi(['uninstall','--git']);assert.equal(existsSync(pre),false);assert.equal(existsSync(push),false);
  const custom='#!/bin/sh\n# developer-owned hook\nexit 0\n';writeFileSync(pre,custom,{mode:0o755});
  lumi(['init','--git'],3);assert.equal(readFileSync(pre,'utf8'),custom);assert.equal(existsSync(push),false);
  rmSync(pre);
  for(const [agent,folder,file] of [['claude','.claude','settings.json'],['codex','.codex','hooks.json']]){
    const path=join(cwd,folder,file);mkdirSync(join(cwd,folder));
    const before={hooks:{Stop:[{hooks:[{type:'command',command:'existing'}]}]},permissions:{deny:['Bash(example)']}};
    writeFileSync(path,JSON.stringify(before));
    lumi(['init','--'+agent,'--dry-run']);assert.deepEqual(JSON.parse(readFileSync(path)),before);
    lumi(['init','--'+agent]);const installed=JSON.parse(readFileSync(path));assert.equal(installed.hooks.Stop.length,2);
    assert.deepEqual(installed.permissions,before.permissions);
    lumi(['uninstall','--'+agent]);assert.deepEqual(JSON.parse(readFileSync(path)),before);
  }
  const skillDir=join(cwd,'.agents','skills','lumi-guardrail');
  const skill=join(skillDir,'SKILL.md');
  const skillOwner=join(skillDir,'.lumi-verify-owner');
  lumi(['init','--skill','--target','codex']);
  assert.deepEqual(readFileSync(skill),readFileSync(join(source,'integrations','skills','lumi-guardrail','SKILL.md')));
  assert.ok(existsSync(skillOwner));
  lumi(['uninstall','--skill','--target','codex']);assert.equal(existsSync(skill),false);assert.equal(existsSync(skillOwner),false);
  timed('uninstallMs',()=>npm(['uninstall','--save-dev','--package-lock=false','--ignore-scripts','--offline','--no-audit','--no-fund','lumi-verify']));
  assert.equal(existsSync(join(cwd,'node_modules','lumi-verify')),false);
  assert.equal(existsSync(join(cwd,'node_modules','.bin',process.platform==='win32'?'lumi-verify.cmd':'lumi-verify')),false);
  console.log(JSON.stringify({kind:'packed-install-smoke',status:'passed',version:pack[0].version,platform:process.platform,node:process.version,
    timings,controls:['real-bin','read-only','mutation-plan','mutation-kill','explicit-trust','dirty-refusal','real-pre-commit','native-fail','native-pass','hook-preservation','agent-config-roundtrip','skill-ownership','package-uninstall'],
    limitations:['Synthetic local fixture; timing includes npm invocation where applicable; not customer activation, native agent runtime or comparative defect benchmark.']},null,2));
}finally{rmSync(dir,{recursive:true,force:true});}
