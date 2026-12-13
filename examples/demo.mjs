import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {plan,formatPlan} from '../src/plan.mjs';
import {runGate,formatGate} from '../src/gate.mjs';
const dir=mkdtempSync(join(tmpdir(),'lumi-demo-')),cwd=join(dir,'repo');
const git=(where,...args)=>execFileSync('git',args,{cwd:where,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
try{
  git(dir,'init','-q',cwd);git(cwd,'config','user.name','Lumi Demo');git(cwd,'config','user.email','demo@example.invalid');git(cwd,'config','commit.gpgsign','false');git(cwd,'config','core.autocrlf','false');
  const source=join(cwd,'payment.cjs'),good='module.exports=(balance,amount)=>amount>0&&amount<=balance?balance-amount:balance;\n';
  writeFileSync(source,good);
  writeFileSync(join(cwd,'payment.test.cjs'),'const assert=require("node:assert/strict");const transfer=require("./payment.cjs");assert.equal(transfer(5,2),3);\n');
  git(cwd,'add','.');git(cwd,'commit','-qm','base');const base=git(cwd,'rev-parse','HEAD');
  writeFileSync(source,'module.exports=(balance,amount)=>amount>0&&amount<balance?balance-amount:balance;\n');
  console.log('1. A boundary defect, with no changes to the existing test.\n'+formatPlan(plan({cwd})));
  git(cwd,'add','.');git(cwd,'commit','-qm','introduce boundary defect');
  writeFileSync(join(dir,'commands.json'),JSON.stringify({version:1,commands:[{id:'unit',scope:'Existing unit test',argv:[process.execPath,'payment.test.cjs'],timeoutMs:5000}]}));
  writeFileSync(join(dir,'acceptance.json'),JSON.stringify({version:1,cases:[{id:'exact-balance',requirement:'Allow transfer of the exact balance',argv:[process.execPath,'-e','console.log(JSON.stringify(require("./payment.cjs")(5,5)))'],timeoutMs:5000,expect:{exitCode:0,stdoutJson:0}}]}));
  const policyPath=join(dir,'gate.json');writeFileSync(policyPath,JSON.stringify({version:1,stages:[{id:'unit',kind:'check',policy:'commands.json'},{id:'acceptance',kind:'contract',policy:'acceptance.json'}]}));
  const broken=runGate({cwd,base,policyPath});console.log('2. Existing unit test passes; independent acceptance catches the bug.\n'+formatGate(broken));
  assert.equal(broken.verdict,'failed');assert.equal(broken.stages[0].verdict,'checks-passed');assert.equal(broken.stages[1].verdict,'failed');
  writeFileSync(source,good);git(cwd,'add','.');git(cwd,'commit','-qm','repair boundary defect');
  const fixed=runGate({cwd,base,policyPath});console.log('3. After repair both configured stages pass.\n'+formatGate(fixed));assert.equal(fixed.verdict,'checks-passed');
}finally{rmSync(dir,{recursive:true,force:true});}
