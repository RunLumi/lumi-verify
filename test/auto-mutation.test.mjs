import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,writeFileSync,existsSync,mkdirSync,rmSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gitText} from '../integration-tests/git-fixture.mjs';
import {discoverSuite,sites} from '../src/auto/plan.mjs';
import {inventory,mutateBytes} from '../src/auto/runner.mjs';
import {improve,measure} from '../src/auto/loop.mjs';
import {witness} from '../src/auto/proposals.mjs';
import {hash} from '../src/git.mjs';

const cli=fileURLToPath(new URL('../bin/lumi-verify.mjs',import.meta.url));
const source='export const adult = n => n >= 18;\n';
const imports="import {test} from 'node:test';import assert from 'node:assert/strict';import {adult} from './lib.js';\n";
const weak=imports+"test('neighbors',()=>{assert.equal(adult(17),false);assert.equal(adult(19),true)});\n";
const trust='--trust-project',draft='--improve';

function fixture(t,{code=source,suite=weak,script='node --test'}={}){
  const parent=mkdtempSync(join(tmpdir(),'lumi-mutate-test-')),cwd=join(parent,'my project');
  t.after(()=>rmSync(parent,{recursive:true,force:true,maxRetries:4}));
  mkdirSync(cwd);
  const git=(...args)=>gitText(cwd,...args);
  const write=(path,text)=>writeFileSync(join(cwd,path),text);
  const commit=()=>{git('add','.');git('-c','user.name=Smoke','-c','user.email=test@example.invalid','commit','-qm','fixture');};
  git('init','-q','-b','main','--template=');
  git('config','core.autocrlf','false');
  git('config','commit.gpgsign','false');
  write('lib.js',code);
  write('test.js',suite);
  write('package.json',JSON.stringify({type:'module',scripts:{test:script}}));
  commit();
  function run(expected,...args){
    const env={...process.env,LUMI_TEST_SECRET:'sentinel'};delete env.NODE_TEST_CONTEXT;
    const r=spawnSync(process.execPath,[cli,'mutate','--json',...args],{cwd,env,encoding:'utf8',timeout:90000});
    assert.equal(r.status,expected,JSON.stringify({stdout:r.stdout,stderr:r.stderr,error:r.error?.message}));
    assert.doesNotMatch(r.stdout,/sentinel/);
    if(expected!==3)return JSON.parse(r.stdout);
  }
  return {parent,cwd,write,commit,run,git};
}

test('read-only by default, even on an unsupported project. Reject contradictory options',t=>{
  const {cwd,parent,run,write,commit,git}=fixture(t);
  const marker=join(parent,'marker');
  write('test.js',"import {writeFileSync} from 'node:fs';writeFileSync("+JSON.stringify(marker)+",'ran');\n"+weak);
  commit();
  const r=run(2);
  assert.equal(r.mode,'plan');
  assert.equal(r.runner.name,'node');
  assert.deepEqual(r.issues,['discovery-only']);
  assert.equal(r.eligible,1);
  assert.equal(r.runs,undefined);
  for(const args of [[draft],['--out',parent,trust],['--base','HEAD','--all'],['--limit','0'],['--limit','51'],[trust,trust],['--unknown']])
    run(3,...args);
  assert.ok(run(2,trust,draft,'--out',cwd).issues.includes('setup-error'));
  assert.ok(run(2,trust,'--budget-ms','1').issues.some(x=>x.includes('budget')));
  write('dirty','x');
  assert.ok(run(2,trust).issues.includes('requires-clean-HEAD'));
  write('package.json',JSON.stringify({scripts:{test:'node unknown.js'}}));commit();
  assert.ok(run(2,trust).issues.includes('unsupported-runner'));
  assert.equal(git('status','--porcelain'),'');
  assert.equal(existsSync(marker),false);
});

test('weak suite → verified draft → separate adoption → independently killed. Never self-approve',t=>{
  const {run,write,commit,git,parent,cwd}=fixture(t);
  write('lib.js',source+'// documented\n');commit();
  const r=run(1,trust,draft,'--out',parent);
  assert.equal(r.input.reference,git('rev-parse','HEAD^'));
  assert.equal(r.verdict,'survivors');
  assert.deepEqual(r.before,{killed:0,survived:1,unknown:0,notRun:0});
  assert.deepEqual(r.withProposal,{killed:1,survived:0});
  assert.equal(r.loop.verified[0].basis,'prior-agreement');
  assert.deepEqual(r.loop.newlyDetected,[r.mutants[0].id]);
  const file=readFileSync(r.proposal.path,'utf8');
  assert.match(file,/api0\.adult\(18\)\);\s+assert\.deepStrictEqual\(actual, true\)/);
  assert.equal(hash(file),r.proposal.sha256);
  assert.equal(r.proposal.reviewRequired,true);
  assert.deepEqual(JSON.parse(readFileSync(join(dirname(r.proposal.path),'report.json'))),r);
  assert.equal(git('status','--porcelain'),'');
  assert.equal(existsSync(join(cwd,r.runner.proposal)),false);
  write(r.runner.proposal,file);commit();
  const next=run(0,trust,draft,'--all');
  assert.equal(next.verdict,'all-selected-killed');
  assert.equal(next.baseline.passed,2);
  assert.equal(next.before.killed,1);
  assert.equal(next.loop,undefined);
  assert.equal(next.runs.probes,0);
  assert.equal(git('status','--porcelain'),'');
});

test('new module, explicit Node file and two separate survivors close in a bounded loop',t=>{
  const {run,parent}=fixture(t,{script:'node --test test.js',code:source+'export function senior(n){return n > 64;}\n'});
  const r=run(1,trust,draft,'--out',parent);
  assert.equal(r.before.survived,2);
  assert.equal(r.loop.verified.length,2);
  assert.equal(r.loop.verified.every(w=>w.basis==='new-module-characterization'),true);
  assert.equal(r.withProposal.killed,2);
  assert.equal(r.loop.attempts,2);
});

test('changed lines only. A changed contract cannot be ratified by characterizing HEAD',t=>{
  const {run,parent,write,commit,git}=fixture(t,{code:source.replace('>=','>')+'export const plus = n => n + 1;\n'});
  git('switch','-qc','topic');
  write('lib.js',source+'export const plus = n => n + 1;\n');commit();
  const r=run(1,trust,draft,'--out',parent);
  assert.equal(r.input.base,git('rev-parse','main'));
  assert.equal(r.eligible,1);
  assert.equal(r.loop.unresolved[0].reason,'reference-disagrees');
  assert.equal(r.proposal,undefined);
  assert.equal(readdirSync(parent).length,1);
  assert.equal(run(2,'--all').eligible,2);
  assert.equal(run(2,'--base','HEAD^').eligible,1);
  assert.equal(run(2,'--base','HEAD').eligible,0);
  assert.ok(run(2,'--file','test.js').issues.includes('no-eligible-sites'));
  assert.ok(run(2,'--base','missing').issues.includes('setup-error'));
});

test('reject failed, empty and missing test evidence, suppress child output and secrets',t=>{
  const {run,write,commit}=fixture(t,{suite:imports+"test('fails',()=>assert.fail('sentinel'));"});
  assert.ok(run(2,trust,draft).issues.includes('baseline-failed'));
  write('test.js',"console.log('sentinel');");commit();
  assert.ok(run(2,trust).issues.some(reason=>reason.startsWith('baseline-')));
  write('test.js',imports+"test('conditional',()=>{console.log('sentinel');assert.equal(process.env.LUMI_TEST_SECRET,undefined);if(!adult(18))throw new TypeError('sentinel')});");commit();
  const r=run(2,trust,draft);
  assert.equal(r.before.unknown,1);
  assert.equal(r.before.killed,0);
  assert.equal(r.proposal,undefined);
  write('test.js',weak+"if(adult(18))test('sometimes',()=>{});");commit();
  assert.equal(run(2,trust).mutants[0].reason,'test-inventory-changed');
  write('test.js',weak+"test.skip('pending',()=>{});");commit();
  assert.ok(run(2,trust).issues.includes('skipped-tests'));
});

test('changes are made only on disposable copies. A dirty original after execution invalidates results',t=>{
  const {run,cwd,write,commit}=fixture(t);
  write('test.js',weak+"import {writeFileSync} from 'node:fs';writeFileSync("+JSON.stringify(join(cwd,'unexpected'))+",'x');");commit();
  const r=run(2,trust);
  assert.ok(r.issues.includes('checkout-changed'));
  assert.equal(readFileSync(join(cwd,'lib.js'),'utf8'),source);
  assert.equal(r.proposal,undefined);
});

test('mask non-code, ignore compound operators and loop headers, preserve exact offsets',()=>{
  const s="// false >=\r\nconst a = 'true +'; const b = /[>=]/;\nfor(let i=0;i<3;i++){}\nconst x=n=>n >= 18 && n !== 23;\nx += 1;\n";
  const found=[...sites('x.js',s)];
  assert.deepEqual(found.map(m=>m.from),['>=','&&','!==']);
  assert.equal(mutateBytes(Buffer.from(s),found[0]),s.replace('n >=','n >'));
  assert.throws(()=>mutateBytes(Buffer.from(''),found[1]));
  assert.deepEqual([...sites('x.js',s,new Set([2]))],[]);
  const tree=new Map([['package.json',{data:Buffer.from('{"scripts":{"test":"vitest run"}}')}],['test/a-test.ts',{}]]);
  assert.equal(discoverSuite(tree).proposal,'test/lumi-generated-test.ts');
  assert.equal(inventory([],0,'draft').reason,'no-tests');
  assert.ok(inventory([['a','x','pass']],1,'draft').reason);
  assert.ok(inventory([['a','x','skip']],0,'draft').reason);
  assert.ok(inventory([['a','x','pass'],['draft','y','skip']],0,'draft').reason);
});

test('reject one-ULP noise, including arrays, and never infer equivalence from no witness',async()=>{
  const data=Buffer.from(source),tree=new Map([['lib.js',{data}]]);
  const [site]=sites('lib.js',source);
  for(const delta of [0,Number.EPSILON]){
    const run=async(_,options)=>({observations:[{name:'value',index:0,value:[0.5+(options.site?delta:0)]}]});
    const outcome=await witness(run,tree,null,site);
    assert.equal(outcome.reason,delta?'roundoff-only':'no-distinguishing-input');
  }
});

test('timeouts, failing inventory, flaky assertions and failed final confirmation cannot count as improvements',async()=>{
  const tree=new Map([['lib.js',{data:Buffer.from(source)}]]),sample=[...sites('lib.js',source)];
  const plan={tree,sample,runner:{name:'node',proposal:'draft.test.mjs'}};
  const ok={signature:'same',failures:[],generated:[],killedBy:[],count:1,skipped:0};
  for(const failure of [{reason:'timeout'},{...ok,signature:'other'},{...ok,failures:['bad']}]){
    const report={mutants:[{}]},results=[ok,ok,ok,failure];
    await measure(async()=>results.shift(),plan,report);
    assert.equal(report.mutants[0].status,'unknown');
  }
  const report={mutants:[{status:'survived',failedAssertions:0}],baseline:{inventory:'same'}};
  let confirm=false;
  const run=async(_,options)=>{
    if(options.query)return {observations:[{name:'adult',index:0,value:!options.site}]};
    const [name]=JSON.parse('['+options.source.match(/test\(("[^"]*")/)[1]+']');
    if(options.site){confirm=true;return {...ok,generated:[name],failures:['hit'],killedBy:[name]};}
    return confirm?{reason:'timeout'}:{...ok,generated:[name]};
  };
  assert.equal(await improve(run,plan,report,null),'timeout');
  assert.equal(report.loop.source,undefined);
  assert.deepEqual(report.loop.verified,[]);
});

test('object fields are checked without getters. Adoption with explicit file lists is independently measurable',t=>{
  const code="export const check = n => ({ok:n >= 18,get privateValue(){throw Error('must not read')}});\n";
  const suite=imports.replace('adult','check')+"test('above',()=>assert.equal(check(19).ok,true));";
  const {run,parent,write,commit}=fixture(t,{script:'node --test test.js',code,suite});
  const r=run(1,trust,draft,'--out',parent);
  assert.equal(r.loop.verified[0].property,'ok');
  const file=readFileSync(r.proposal.path,'utf8');
  assert.doesNotMatch(file,/privateValue/);
  assert.match(file,/check\(18\)\.ok\);\s+assert\.deepStrictEqual\(actual, true/);
  write(r.runner.proposal,file);
  write('package.json',JSON.stringify({type:'module',scripts:{test:'node --test test.js '+r.runner.proposal}}));
  commit();
  assert.equal(run(0,trust,'--all').before.killed,1);
});

test('bounded selections and skipped tests stay inconclusive even if all observed mutants are killed',t=>{
  const code=source+'export const minor = n => n < 18;\n';
  const suite=imports+"test('threshold',()=>assert.equal(adult(18),true));";
  const {run,write,commit}=fixture(t,{code,suite});
  const partial=run(2,trust,'--limit','1');
  assert.equal(partial.before.killed,1);
  assert.deepEqual(partial.issues,['sample-only']);
  write('lib.js',source);
  write('test.js',suite+"test.skip('missing',()=>{});");
  commit();
  const skipped=run(2,trust);
  assert.equal(skipped.before.killed,1);
  assert.deepEqual(skipped.issues,['skipped-tests']);
});

test('one test can cover multiple surviving mutants without generating duplicate checks',t=>{
  const code="export const allowed = n => (n >= 18) && (n >= 18);\n";
  const suite=imports.replace('adult','allowed')+"test('above',()=>assert.equal(allowed(19),true));";
  const {run,parent}=fixture(t,{code,suite});
  const r=run(1,trust,draft,'--out',parent);
  assert.equal(r.before.survived,3);
  assert.equal(r.loop.verified.length,1);
  assert.equal(r.loop.newlyDetected.length,2);
  assert.equal(r.loop.unresolved.length,1);
  assert.equal(r.withProposal.survived,1);
});

test('external examples bind the revision, never fall back to probes, and supply an applicable new-file patch',t=>{
  const {run,cwd,parent,git}=fixture(t);
  const example={path:'lib.js',export:'adult',args:[18],expected:true};
  const path=join(parent,'examples.json');
  const write=(entry,head=git('rev-parse','HEAD'))=>writeFileSync(path,JSON.stringify({schemaVersion:1,head,examples:[entry]}));
  const flags=[trust,draft,'--examples',path,'--out',parent];
  write(example,'0'.repeat(40));
  assert.equal(run(2,...flags).runs,undefined);
  write({...example,property:'x);unsafe('});
  assert.equal(run(2,...flags).runs,undefined);
  write({...example,expected:false});
  const contradicted=run(1,...flags);
  assert.equal(contradicted.runs.probes,0);
  assert.equal(contradicted.proposal,undefined);
  assert.equal(contradicted.loop.unresolved[0].reason,'candidate-failed-original');
  write(example);
  const r=run(1,...flags);
  assert.equal(r.loop.verified[0].basis,'external-example');
  assert.equal(r.examplesSha256,hash(readFileSync(path)));
  assert.equal(r.runs.probes,0);
  assert.equal(hash(readFileSync(r.proposal.patch)),r.proposal.patchSha256);
  assert.equal(git('status','--porcelain'),'');
  git('apply','--check',r.proposal.patch);
  git('apply',r.proposal.patch);
  assert.equal(hash(readFileSync(join(cwd,r.runner.proposal))),r.proposal.sha256);
});

test('an assertion thrown inside the project cannot impersonate a failing generated comparison',t=>{
  const code="import assert from 'node:assert/strict';\nexport function adult(n){assert(n >= 18);return true;}\n";
  const suite=imports+"test('above',()=>assert.equal(adult(19),true));";
  const {run,git,parent}=fixture(t,{code,suite});
  const path=join(parent,'examples.json');
  writeFileSync(path,JSON.stringify({schemaVersion:1,head:git('rev-parse','HEAD'),
    examples:[{path:'lib.js',export:'adult',args:[18],expected:true}]}));
  const r=run(1,trust,draft,'--examples',path,'--out',parent);
  assert.equal(r.loop.unresolved[0].reason,'nonassertion-or-runner-failure');
  assert.equal(r.proposal,undefined);
});
