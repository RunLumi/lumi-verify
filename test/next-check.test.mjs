import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {gitText} from '../integration-tests/git-fixture.mjs';
import {prReport,formatPrReport} from '../src/pr-report.mjs';
import {replayCandidate,restoration} from '../src/behavior.mjs';
import {brief,nextCheck} from '../src/next-check.mjs';
import {review} from '../src/review.mjs';
import {assessMutations} from '../src/mutations.mjs';

const cli=fileURLToPath(new URL('../bin/lumi-verify.mjs',import.meta.url));
const testPath='src/gate.test.js';
const before="it('sensitive boundary',()=>expect(allowed(5)).toBe(true))\n";
const after=before.replace('true','false');
const source='export const allowed = n => n >= 5;\n';
function fixture(t){
  const dir=mkdtempSync(join(tmpdir(),'lumi-review-')),cwd=join(dir,'repo');
  t.after(()=>rmSync(dir,{recursive:true,force:true,maxRetries:3}));
  mkdirSync(join(cwd,'src'),{recursive:true});
  const git=(...args)=>gitText(cwd,...args);
  const write=(p,s)=>writeFileSync(join(cwd,p),s);
  const commit=()=>{git('add','.');git('-c','user.name=Fixture','-c','user.email=test@example.org','commit','-qm','case');return git('rev-parse','HEAD');};
  git('init','-q','--template=','-b','main');
  git('config','core.autocrlf','false');
  git('config','commit.gpgsign','false');
  write('package.json',JSON.stringify({type:'module',scripts:{test:'node --test'}}));
  write('src/gate.js','export const allowed = n => n > 5;\n');
  write(testPath,before);
  const base=commit();
  git('checkout','-qb','change');
  write('src/gate.js',source);
  return {dir,cwd,base,commit,git,write};
}

test('unchanged assertion count can hide an edited expectation. Preserve both review scopes',t=>{
  const {cwd,base,write,commit}=fixture(t);
  write(testPath,after);
  const head=commit();
  const r=prReport({cwd,base});
  assert.equal(r.plan.findings.length,0);
  assert.equal(r.nextCheck.code,'REPLAY_EDIT');
  assert.equal(r.nextCheck.line,1);
  assert.equal(r.nextCheck.side,'base');
  assert.equal(r.verdict,'inconclusive');
  const run=(...args)=>execFileSync(process.execPath,[cli,...args],{cwd,encoding:'utf8'});
  const text=run('pr-report','--brief','--json','--base',base);
  assert.doesNotMatch(text,/sensitive boundary|allowed|toBe/);
  assert.equal(JSON.parse(text).input.head,head);
  assert.equal(JSON.parse(run('review','--brief','--json')).nextCheck.scope,'committed');
  assert.match(run('pr-report','--brief','--base',base),/Check first/);
  write(testPath,before);
  assert.equal(review({cwd,base}).nextCheck.scope,'working');
  write(testPath,after+'// pending review\n');
  assert.equal(review({cwd,base}).nextCheck,null);
});

test('only substitute a unique executable literal expectation with the same input and name',()=>{
  const pair=(a,b)=>'@@ -1 +1 @@\n-'+a+'+'+b;
  assert.equal(restoration(pair(before,after),after+'// new\n',()=>before).restored,before+'// new\n');
  for(const b of [after.replace('5','6'),after.replace('sensitive','new'),after.replace('false','value'),after.replace('toBe','toEqual')])
    assert.deepEqual(restoration(pair(before,b),b,()=>before).names,[]);
  assert.deepEqual(restoration(pair(before,after),after+after,()=>before).names,[]);
  const commented='@@ -2 +2 @@\n-'+before+'+'+after;
  assert.deepEqual(restoration(commented,'/*\n'+after+'*/',()=>'/*\n'+before+'*/').names,[]);
  const remove='@@ -1 +0,0 @@\n-'+before;
  const cue=(a,b)=>replayCandidate(testPath,remove,side=>side==='base'?a:b);
  assert.deepEqual(cue(before,''),{path:testPath,lines:[1]});
  assert.equal(cue(before,before),null);
  assert.equal(cue(before+before,''),null);
  assert.equal(cue(before,null),null);
  assert.equal(replayCandidate(testPath,'@@ -2 +1,0 @@\n-'+before,side=>side==='base'?'/*\n'+before+'*/':'/*\n*/'),null);
});

test('only exact changed line hits join survivors. Stale, missing and ambiguous evidence stays unknown',t=>{
  const {dir,cwd,base,commit}=fixture(t);
  commit();
  const reportPath=join(dir,'test.info'),mutationReportPath=join(dir,'json');
  const options={cwd,base,reportPath,mutationReportPath};
  const lcov=(path,n=1)=>writeFileSync(reportPath,'SF:'+path+'\nDA:'+n+',1\nend_of_record\n');
  const m={id:'@private',status:'Survived',location:{start:{line:1,column:1},end:{line:1,column:7}}};
  const file={source,mutants:[m]};
  function check(){
    writeFileSync(mutationReportPath,JSON.stringify({schemaVersion:'1.0',files:{'src/gate.js':file}}));
    return prReport(options);
  }
  lcov('src/gate.js');
  const report=check(),mini=brief(report);
  assert.equal(mini.verdict,'inconclusive');
  assert.equal(mini.nextCheck.code,'COVERED_SURVIVOR');
  assert.equal(mini.nextCheck.evidence,'untrusted-import');
  assert.match(mini.summary.mutationSha256,/^[a-f0-9]{64}$/);
  assert.doesNotMatch(JSON.stringify(mini)+formatPrReport(report),/@private|export const/);
  report.nextCheck.path='@bot|<script>\n';
  assert.doesNotMatch(formatPrReport(report),/@bot|<script>/);
  report.nextCheck.path='x'.repeat(241);
  assert.equal(brief(report).nextCheck.pathOmitted,true);
  lcov('other/gate.js');assert.equal(check().nextCheck.code,'SURVIVOR');
  lcov('src/gate.js',2);assert.equal(check().nextCheck.code,'SURVIVOR');
  m.status='NoCoverage';assert.equal(check().nextCheck.code,'NO_COVERAGE');
  m.status='Timeout';assert.equal(check().nextCheck,null);
  m.status='Survived';file.source='older';
  assert.equal(check().nextCheck,null);
  file.source=source;file.mutants.push(m);
  assert.throws(check,/Duplicate/);
  const limited={files:[{path:'x',hit:[],missed:[],lineListsTruncated:true}]};
  assert.equal(nextCheck({replayCandidates:[]},limited,{findings:[{path:'x',line:101,status:'Survived'}]}).code,'SURVIVOR');
});

test('round-trip a measured native sample. Ignore hypothetical kills and reject mismatched revisions or sites',t=>{
  const {dir,cwd,base,write,git,commit}=fixture(t);
  write(testPath,"import {test} from 'node:test';import assert from 'node:assert/strict';import {allowed} from './gate.js';\ntest('above',()=>assert.equal(allowed(6),true));\n");
  const head=commit(),mutationReportPath=join(dir,'measurement.json');
  const env={...process.env};delete env.NODE_TEST_CONTEXT;
  let output;
  try{execFileSync(process.execPath,[cli,'mutate','--base',base,'--trust-project','--json'],{cwd,env,stdio:'pipe'});}
  catch(e){assert.equal(e.status,1,String(e.stderr)+String(e.stdout));output=JSON.parse(e.stdout);}
  assert.equal(output.before.survived,1);
  git('checkout','-q','main');
  const opts={cwd,base,head,mutationReportPath};
  function read(r){
    writeFileSync(mutationReportPath,JSON.stringify(r));
    return prReport(opts);
  }
  assert.equal(read(output).nextCheck.code,'SURVIVOR');
  const reported=read({...output,mode:'improve',withProposal:{killed:1,survived:0},proposal:{path:'sensitive'}});
  assert.equal(reported.mutations.counts.Survived,1);
  assert.doesNotMatch(JSON.stringify(reported),/sensitive/);
  assert.throws(()=>assessMutations({...opts,reportPath:mutationReportPath}),/Unsupported/);
  for(const bad of [{mode:'plan'},{input:{...output.input,head:base}},{input:{...output.input,base:null}},
    {before:{survived:0}},{mutants:[]},{mutants:[{...output.mutants[0],line:3}]},
    {mutants:[{...output.mutants[0],status:'killed'}]}])assert.throws(()=>read({...output,...bad}));
});
