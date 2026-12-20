import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {prReport,formatPrReport} from '../src/pr-report.mjs';
import {gitText as git} from '../integration-tests/git-fixture.mjs';
function fixture(t){
  const dir=mkdtempSync(join(tmpdir(),'lumi-pr-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const cwd=join(dir,'repo');git(dir,'init','-q','-b','main',cwd);
  git(cwd,'config','user.name','Lumi');git(cwd,'config','user.email','test@example.invalid');git(cwd,'config','commit.gpgsign','false');git(cwd,'config','core.autocrlf','false');
  writeFileSync(join(cwd,'payment.js'),'const n=1;\n');writeFileSync(join(cwd,'payment.test.js'),'test("case",()=>{});\n');
  git(cwd,'add','.');git(cwd,'commit','-qm','base');const base=git(cwd,'rev-parse','HEAD');
  git(cwd,'checkout','-qb','feature');writeFileSync(join(cwd,'payment.js'),'const n=2;\n');
  writeFileSync(join(cwd,'payment.test.js'),'test.skip("case",()=>{});\n');git(cwd,'add','.');git(cwd,'commit','-qm','feature');
  const head=git(cwd,'rev-parse','HEAD');
  git(cwd,'checkout','-q','main');writeFileSync(join(cwd,'unrelated.js'),'// base only\n');git(cwd,'add','.');git(cwd,'commit','-qm','advance base');
  git(cwd,'checkout','-q','feature');
  return {cwd,dir,base,head};
}
test('PR report uses merge base, excludes unrelated base changes and shows test integrity',t=>{
  const f=fixture(t),r=prReport({cwd:f.cwd,base:'main',head:f.head});
  assert.equal(r.input.mergeBase,f.base);assert.notEqual(r.input.baseTarget,f.base);
  assert.equal(r.plan.summary.changed,2);assert.ok(!r.plan.items.some(x=>x.path==='unrelated.js'));
  assert.ok(r.plan.findings.some(x=>x.code==='TEST_FOCUS_OR_SKIP'));assert.equal(r.verdict,'inconclusive');
  assert.match(formatPrReport(r),/Advisory only/);
});
test('PR integrity ignores skip-marker text in JavaScript strings, comments, templates and regexes',t=>{
  const f=fixture(t),path=join(f.cwd,'payment.test.mjs');
  writeFileSync(join(f.cwd,'payment.test.js'),'test("case",()=>{});\n');
  writeFileSync(path,[
    `const single='test.skip("single",()=>{})';`,
    `const double="it.only('double')";`,
    `const pattern=/test.skip\\(/;`,
    `if(true) /test.skip\\(/.test('value');`,
    `// test.skip('comment',()=>{})`,
    `/* describe.only('comment',()=>{}) */`,
    "const template=`literal test.skip('template')`;"
  ].join('\n')+'\n');
  git(f.cwd,'add','.');git(f.cwd,'commit','-qm','add marker strings');
  const head=git(f.cwd,'rev-parse','HEAD');
  const r=prReport({cwd:f.cwd,base:f.base,head});
  assert.ok(!r.plan.findings.some(x=>x.code==='TEST_FOCUS_OR_SKIP'));
});
test('PR integrity sees executable skip calls inside template interpolation',t=>{
  const f=fixture(t),path=join(f.cwd,'payment.test.mjs');
  writeFileSync(join(f.cwd,'payment.test.js'),'test("case",()=>{});\n');
  writeFileSync(path,'const marker=`text ${test.skip("real",()=>{})}`;\n');
  git(f.cwd,'add','.');git(f.cwd,'commit','-qm','add executable template marker');
  const head=git(f.cwd,'rev-parse','HEAD');
  const r=prReport({cwd:f.cwd,base:f.base,head});
  const finding=r.plan.findings.find(x=>x.code==='TEST_FOCUS_OR_SKIP');
  assert.deepEqual(finding?.lines,[{side:'head',line:1}]);
});
test('PR integrity keeps Python skip markers visible',t=>{
  const f=fixture(t),path=join(f.cwd,'test_skip.py');
  writeFileSync(path,'@pytest.mark.skip\ndef test_case():\n    pass\n');
  git(f.cwd,'add','.');git(f.cwd,'commit','-qm','add Python skip marker');
  const head=git(f.cwd,'rev-parse','HEAD');
  const r=prReport({cwd:f.cwd,base:f.base,head});
  assert.ok(r.plan.findings.some(x=>x.code==='TEST_FOCUS_OR_SKIP'));
});
test('PR report adds imported coverage without changing advisory verdict',t=>{
  const f=fixture(t),reportPath=join(f.dir,'coverage.lcov');
  writeFileSync(reportPath,'SF:payment.js\nDA:1,0\nend_of_record\n');
  const r=prReport({cwd:f.cwd,base:'main',head:f.head,reportPath});
  assert.equal(r.coverage.totals.missedLines,1);assert.equal(r.verdict,'inconclusive');
  assert.match(formatPrReport(r),/Imported changed-line coverage/);
});
test('PR markdown encodes untrusted filename syntax and does not inject tables or mentions',t=>{
  const f=fixture(t),r=prReport({cwd:f.cwd,base:'main',head:f.head});
  r.plan.items[0].path='x|@everyone<script>[bad](https://example.invalid)\n# heading';
  const s=formatPrReport(r);
  assert.doesNotMatch(s,/<script>|@everyone|\[bad\]\(|\n# heading/);
  assert.match(s,/&#124;/);assert.match(s,/&#64;/);
});
test('PR report CLI succeeds only as an advisory report',t=>{
  const f=fixture(t),cli=fileURLToPath(new URL('../bin/lumi-verify.mjs',import.meta.url));
  const output=execFileSync(process.execPath,[cli,'pr-report','--base','main','--json'],{cwd:f.cwd,encoding:'utf8'});
  assert.equal(JSON.parse(output).verdict,'inconclusive');
  assert.throws(()=>prReport({cwd:f.cwd}),/explicit --base/);
});
