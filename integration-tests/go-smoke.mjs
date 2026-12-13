import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {testRun} from '../src/test-run.mjs';
const dir=mkdtempSync(join(tmpdir(),'lumi-go-smoke-')),cwd=join(dir,'repo');
const git=(where,...args)=>execFileSync('git',args,{cwd:where,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
try{
  git(dir,'init','-q',cwd);git(cwd,'config','user.name','Lumi');git(cwd,'config','user.email','test@example.invalid');git(cwd,'config','commit.gpgsign','false');
  writeFileSync(join(cwd,'go.mod'),'module example.invalid/fixture\n\ngo 1.22\n');
  writeFileSync(join(cwd,'logic.go'),'package fixture\nfunc Add(a,b int) int { return a+b }\n');
  writeFileSync(join(cwd,'logic_test.go'),'package fixture\nimport "testing"\nfunc TestAdd(t *testing.T) { if Add(2,2)!=4 {t.Fatal("wrong sum")} }\n');
  git(cwd,'add','.');git(cwd,'commit','-qm','base');const base=git(cwd,'rev-parse','HEAD');
  const good=testRun({cwd,base,trustProject:true,runner:'go',timeoutMs:180000});console.log(JSON.stringify(good,null,2));assert.equal(good.verdict,'checks-passed');assert.equal(good.counts.passed,1);
  writeFileSync(join(cwd,'logic.go'),'package fixture\nfunc Add(a,b int) int { return a-b }\n');git(cwd,'add','.');git(cwd,'commit','-qm','regression');
  const bad=testRun({cwd,base,trustProject:true,runner:'go',timeoutMs:180000});console.log(JSON.stringify(bad,null,2));assert.equal(bad.verdict,'failed');assert.equal(bad.counts.failed,1);
}finally{rmSync(dir,{recursive:true,force:true});}
