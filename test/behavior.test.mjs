import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {recover,interpret,behavior} from '../src/behavior.mjs';
import {hash} from '../src/git.mjs';

test('read-only CLI finds removed tests and retains new tests without touching the checkout',()=>{
  const cwd=mkdtempSync(join(tmpdir(),'lumi-behavior-'));
  const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8'});
  try{
    git('init','-q');
    git('config','core.autocrlf','false');
    mkdirSync(join(cwd,'src'));
    const name=join(cwd,'src','a.test.ts');
    const removed="it('old behavior',()=>{throw Error('never execute during scan')})\n";
    const kept="test('still here',()=>{})\n";
    const added="test('new',()=>{})\n";
    for(const value of [removed+kept,kept+added]){
      writeFileSync(name,value);
      git('add','.');
      git('-c','user.email=test@example.org','-c','user.name=Review','commit','-qm','fixture');
    }
    const cli=fileURLToPath(new URL('../bin/lumi-verify.mjs',import.meta.url));
    const r=spawnSync(process.execPath,[cli,'behavior','--base','HEAD^','--json'],{cwd,encoding:'utf8'});
    assert.equal(r.status,2,r.stderr);
    const out=JSON.parse(r.stdout);
    assert.equal(out.verdict,'review');
    assert.deepEqual(out.candidates,[{path:'src/a.test.ts',names:['old behavior'],restoredSha256:hash(removed+kept+added)}]);
    assert.equal(git('status','--porcelain'),'');
  }finally{rmSync(cwd,{recursive:true,force:true});}
});
test('recovery only reinserts deletion hunks and handles multiple offsets',()=>{
  const diff="@@ -1 +0,0 @@\n-it('a',f)\n@@ -3 +1,0 @@\n-test('b',g)\n";
  // Git omits the count for a one-line deletion.
  assert.equal(recover(diff,'keep\n').restored,"it('a',f)\nkeep\ntest('b',g)\n");
  assert.deepEqual(recover("@@ -1 +1 @@\n-it('old',f)\n+it('new',f)\n",'').names,[]);
});
test('execution requires explicit trust and separate runtime',()=>{
  for(const args of [[],['--policy','p','--runtime','d'],['--trust-project'],['--base','HEAD','--trust-project']])
    assert.throws(()=>behavior(args));
});
test('only observed assertion failures count, never empty or failed setup',()=>{
  const one={title:'case',fullName:'suite case',status:'failed',failureMessages:['AssertionError: mismatch']};
  const report={numTotalTests:1,numPassedTests:0,numFailedTests:1,success:false,testResults:[{assertionResults:[one]}]};
  assert.deepEqual(interpret(report,1,'case').failed,['case']);
  assert.throws(()=>interpret(report,0));
  assert.throws(()=>interpret(report,1,'other'));
  for(const bad of [[],[one,one],[{...one,status:'skipped'}],[{...one,failureMessages:['Timeout']}]]){
    assert.throws(()=>interpret({...report,testResults:[{assertionResults:bad}]},1));
  }
});
test('Hono evidence binds both policies, repeated failures, repair and paired mutants',()=>{
  const load=s=>readFileSync(new URL('../benchmarks/cases/ho5636/'+s+'.json',import.meta.url));
  for(const key of ['review','policy']){
    const bytes=load(key),p=JSON.parse(bytes),r=JSON.parse(load(key+'.result'));
    assert.equal(hash(bytes),r.policySha256);
    assert.equal(r.verdict,p.fixed?'regression-reproduced':'behavior-change');
    assert.deepEqual(r.repeatedFailures,p.expected);
    assert.equal(r.head,p.head);
    assert.equal(r.base,p.base);
    for(const name of p.expected){
      const trials=r.runs.filter(t=>t.id.startsWith('head-restored-')&&t.selected===name);
      assert.equal(trials.length,2);
      for(const t of trials)assert.deepEqual(t.failed,[name]);
    }
    if(!p.fixed)continue;
    assert.equal(r.fixed,p.fixed);
    const run=id=>r.runs.find(x=>x.id===id);
    assert.deepEqual(run('fixed').failed,[]);
    assert.equal(run('fixed').total,10);
    for(const m of p.mutants){
      assert.equal(run(m.id+'-surviving').total,7);
      assert.deepEqual(run(m.id+'-surviving').failed,[]);
      assert.deepEqual(run(m.id+'-restored').failed,[m.detectedBy]);
    }
  }
});
