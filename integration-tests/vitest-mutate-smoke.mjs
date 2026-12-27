// A real Vitest runner, provisioned outside the checkout by CI. No npm calls here.
import {spawnSync,execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,mkdirSync,rmSync,symlinkSync,writeFileSync,realpathSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {gitText} from './git-fixture.mjs';

const modules=realpathSync(process.argv[2]);
const cli=fileURLToPath(new URL('../bin/lumi-verify.mjs',import.meta.url));
const dir=mkdtempSync(join(tmpdir(),'lumi-vitest-')),cwd=join(dir,'project');
const git=(...args)=>gitText(cwd,...args);
const write=(file,data)=>writeFileSync(join(cwd,file),data);
const commit=()=>{
  git('add','.');
  git('-c','user.name=Lumi smoke','-c','user.email=smoke@example.invalid','commit','-qm','local fixture');
};
const run=(expected,...args)=>{
  const r=spawnSync(process.execPath,[cli,'mutate','--all','--trust-project','--json',...args],{cwd,encoding:'utf8',timeout:120000});
  assert.equal(r.status,expected,r.stderr+' '+r.stdout);
  return JSON.parse(r.stdout);
};
try{
  mkdirSync(join(cwd,'test'),{recursive:true});
  git('init','-q','-b','main','--template=');
  git('config','core.autocrlf','false');
  git('config','commit.gpgsign','false');
  write('.gitignore','node_modules\n');
  symlinkSync(modules,join(cwd,'node_modules'),process.platform==='win32'?'junction':'dir');
  write('package.json',JSON.stringify({type:'module',scripts:{test:'vitest run'}}));
  write('vitest.config.js','export default {test:{include:["test/**/*-test.ts"]}};\n');
  write('shipping.ts','export const free = (value: number) => value >= 50;\n');
  write('test/shipping-test.ts',`import {test,expect} from 'vitest';
import {free} from '../shipping.ts';
test('below minimum',()=>expect(free(49)).toBe(false));
test('above minimum',()=>expect(free(51)).toBe(true));
`);
  commit();
  const weak=run(1,'--improve','--out',dir);
  assert.equal(weak.runner.name,'vitest');
  assert.equal(weak.baseline.passed,2);
  assert.equal(weak.before.survived,1);
  assert.equal(weak.withProposal.killed,1);
  assert.equal(git('status','--porcelain'),'');
  assert.equal(weak.runner.proposal,'test/lumi-generated-test.ts');
  const proposal=readFileSync(weak.proposal.path,'utf8');
  assert.match(proposal,/api0\.free\(50\)\);\s+assert\.deepStrictEqual\(actual, true\)/);
  write(weak.runner.proposal,proposal);
  commit();
  const strong=run(0);
  assert.equal(strong.baseline.passed,3);
  assert.equal(strong.before.killed,1);
  assert.equal(strong.mutants[0].id,weak.mutants[0].id);
  console.log('Vitest '+strong.runner.version+' verified the survivor, proposed test and independent adoption.');
}finally{
  rmSync(dir,{recursive:true,force:true,maxRetries:4});
}

// Exercise both replay paths with the same reviewed Vitest runtime. No external competitor required.
const controls=fileURLToPath(new URL('../benchmarks/replay-comparison/run.mjs',import.meta.url));
execFileSync(process.execPath,[controls,'--lumi-only',dirname(modules)],{stdio:'inherit',timeout:180000});
