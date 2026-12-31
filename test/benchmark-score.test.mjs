import test from 'node:test';
import assert from 'node:assert/strict';
import {score} from '../benchmarks/score.mjs';
const digest=character=>character.repeat(64);
function observation(revision,index,result='clear'){
  return {
    result,ms:100,tokens:null,revision_sha:revision,
    input_sha256:digest('a'),budget_sha256:digest('b'),
    environment_profile_sha256:digest('c'),labels_visible:false,fixing_test_visible:false,
    tool_version:`tool-${index}@1`,evidence_ref:`artifact:test/${index}`,
    config_sha256:digest(['d','e','f'][index]),
    environment_sha256:digest(['1','2','3'][index]),
    artifact_sha256:digest(['4','5','6'][index]),
  };
}
const rows=['defect','clean','clean'].map((label,i)=>({
  id:'id'+i,repo:'synthetic/example',sha:String(i).repeat(40),source:'synthetic',runtime:'node',
  split:'holdout',label,match:'id0',
  comparison:{
    base_sha:String(i+3).repeat(40),head_sha:String(i).repeat(40),
    input_mode:'pr-review',
    source_kind:'pull-request',
    change_role:label==='defect'?'bug-introduction':'clean-change',
    patch_sha256:digest(['7','8','9'][i]),input_sha256:digest('a'),
    budget_sha256:digest('b'),environment_profile_sha256:digest('c'),
  },
  ci:observation(String(i).repeat(40),0),
  agent:observation(String(i).repeat(40),1),
  lumi:observation(String(i).repeat(40),2,['detected','unknown','clear'][i]),
}));
test('paired scoring keeps unknowns visible and zero baseline gain undefined',()=>{
  const r=score(rows).holdout;
  assert.equal(r.incremental,1);
  assert.equal(r.relativeGain,null);
  assert.equal(r.lumi.unknownClean,1);
  assert.equal(r.lumi.missingTokens,3);
});
test('paired scoring rejects missing controls and split/pair leakage',()=>{
  assert.throws(()=>score(rows.slice(0,2)));
  for(const patch of [{split:'train'},{runtime:'go'},{ci:null},{match:'other'}])
    assert.throws(()=>score([rows[0],rows[1],{...rows[2],...patch}]));
});

test('paired scoring rejects duplicate revisions with internally consistent evidence',()=>{
  const copied=rows.map(row=>({...row,comparison:{...row.comparison},ci:{...row.ci},agent:{...row.agent},lumi:{...row.lumi}}));
  const duplicateSha=copied[1].sha;
  copied[2].sha=duplicateSha;
  copied[2].comparison.head_sha=duplicateSha;
  for(const key of ['ci','agent','lumi'])copied[2][key].revision_sha=duplicateSha;
  assert.throws(()=>score(copied));
});

test('paired scoring rejects input, budget, revision, or environment-profile mismatches',()=>{
  for(const [field,value] of [
    ['input_sha256',digest('z')],
    ['budget_sha256',digest('z')],
    ['revision_sha',String(9).repeat(40)],
    ['environment_profile_sha256',digest('z')],
  ]){
    const copied=rows.map(row=>({...row,ci:{...row.ci},agent:{...row.agent},lumi:{...row.lumi}}));
    copied[0].lumi[field]=value;
    assert.throws(()=>score(copied));
  }
});

test('a score call requires one shared budget and environment profile',()=>{
  for(const [field,value] of [
    ['budget_sha256',digest('z')],
    ['environment_profile_sha256',digest('z')],
  ]){
    const copied=rows.map(row=>({...row,comparison:{...row.comparison},ci:{...row.ci},agent:{...row.agent},lumi:{...row.lumi}}));
    copied[1].comparison[field]=value;
    for(const key of ['ci','agent','lumi'])copied[1][key][field]=value;
    assert.throws(()=>score(copied));
  }
});

test('paired scoring rejects missing or unbound comparison revisions',()=>{
  const missing=rows.map(row=>({...row,ci:{...row.ci},agent:{...row.agent},lumi:{...row.lumi}}));
  missing[0].comparison=null;
  assert.throws(()=>score(missing));

  const wrongHead=rows.map(row=>({...row,comparison:{...row.comparison},ci:{...row.ci},agent:{...row.agent},lumi:{...row.lumi}}));
  wrongHead[0].comparison.head_sha=String(9).repeat(40);
  assert.throws(()=>score(wrongHead));

  const sameRevision=rows.map(row=>({...row,comparison:{...row.comparison},ci:{...row.ci},agent:{...row.agent},lumi:{...row.lumi}}));
  sameRevision[0].comparison.base_sha=sameRevision[0].comparison.head_sha;
  assert.throws(()=>score(sameRevision));
});

test('paired scoring rejects a fix PR labeled as a defect introduction',()=>{
  const fixAsDefect=rows.map(row=>({...row,comparison:{...row.comparison},ci:{...row.ci},agent:{...row.agent},lumi:{...row.lumi}}));
  fixAsDefect[0].comparison.change_role='fix-change';
  assert.throws(()=>score(fixAsDefect));

  const defectAsClean=rows.map(row=>({...row,comparison:{...row.comparison},ci:{...row.ci},agent:{...row.agent},lumi:{...row.lumi}}));
  defectAsClean[1].comparison.change_role='bug-introduction';
  assert.throws(()=>score(defectAsClean));
});

test('issue-reported defect role is accepted with an evidence source record',()=>{
  const issueRows=rows.map(row=>({...row,comparison:{...row.comparison},ci:{...row.ci},agent:{...row.agent},lumi:{...row.lumi}}));
  for(let index=0;index<issueRows.length;index++){
    const buggySnapshot=String(9).repeat(40)
    const inputDigest=digest(['a','b','c'][index])
    issueRows[index].sha=buggySnapshot
    issueRows[index].comparison.input_mode='issue-triage';
    issueRows[index].comparison.change_role=issueRows[index].label==='defect'?'issue-reported-defect':'nondefect-issue';
    issueRows[index].comparison.source_kind='issue';
    issueRows[index].comparison.base_sha=null;
    issueRows[index].comparison.head_sha=buggySnapshot
    issueRows[index].comparison.input_sha256=inputDigest
    issueRows[index].comparison.patch_sha256=null;
    issueRows[index].source=`https://example.test/issues/${index+1}`;
    for(const key of ['ci','agent','lumi']){
      issueRows[index][key].revision_sha=buggySnapshot
      issueRows[index][key].input_sha256=inputDigest
    }
  }
  assert.equal(score(issueRows).holdout.defects,1);

  const repeatedIssuePacket=issueRows.map(row=>({...row,comparison:{...row.comparison},ci:{...row.ci},agent:{...row.agent},lumi:{...row.lumi}}));
  repeatedIssuePacket[2].comparison.input_sha256=repeatedIssuePacket[1].comparison.input_sha256;
  for(const key of ['ci','agent','lumi'])
    repeatedIssuePacket[2][key].input_sha256=repeatedIssuePacket[1].comparison.input_sha256;
  assert.throws(()=>score(repeatedIssuePacket));

  const mixedMode=issueRows.map(row=>({...row,comparison:{...row.comparison},ci:{...row.ci},agent:{...row.agent},lumi:{...row.lumi}}));
  mixedMode[1].comparison.input_mode='pr-review';
  mixedMode[1].comparison.change_role='clean-change';
  mixedMode[1].comparison.source_kind='pull-request';
  mixedMode[1].comparison.base_sha=String(8).repeat(40);
  mixedMode[1].comparison.patch_sha256=digest('8');
  mixedMode[1].source='https://example.test/pull/2';
  assert.throws(()=>score(mixedMode));

  const fixBody=issueRows.map(row=>({...row,comparison:{...row.comparison},ci:{...row.ci},agent:{...row.agent},lumi:{...row.lumi}}));
  fixBody[0].comparison.change_role='issue-reported-defect';
  fixBody[0].comparison.source_kind='issue';
  fixBody[0].source='https://example.test/pull/1';
  assert.throws(()=>score(fixBody));
});

test('paired scoring requires blind-input declarations and hashed tool evidence',()=>{
  for(const patch of [
    {labels_visible:true},
    {fixing_test_visible:true},
    {tool_version:''},
    {evidence_ref:''},
    {config_sha256:'not-a-digest'},
    {environment_sha256:'not-a-digest'},
    {artifact_sha256:'not-a-digest'},
  ]){
    const copied=rows.map(row=>({...row,ci:{...row.ci},agent:{...row.agent},lumi:{...row.lumi}}));
    Object.assign(copied[0].agent,patch);
    assert.throws(()=>score(copied));
  }
});
