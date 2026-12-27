// Optional comparison on the same generated revisions. Use reviewed external
// tools in a disposable, secret-free environment. No package installation.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync,readFileSync, mkdtempSync, realpathSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const controls=process.argv[2]==='--lumi-only'&&process.argv.length===4;
if(!controls&&(process.argv.length!==5||process.argv[2]!=='--trust-tools'))
  throw Error('Use --trust-tools PATH_TO_GOALLINE_CLI EXTERNAL_VITEST_DIR');
const cli=fileURLToPath(new URL('../../bin/lumi-verify.mjs',import.meta.url));
const goalline=controls?null:realpathSync(process.argv[3]),runtime=realpathSync(process.argv.at(-1));
const vitest=join(runtime,'node_modules/vitest/vitest.mjs');
const dir=mkdtempSync(join(tmpdir(),'lumi-compare-'));
const env={PATH:process.env.PATH,HOME:dir,TMPDIR:dir,GOALLINE_HOME:join(dir,'receipts'),CI:'1'};
const suite='src/threshold.test.js';
const equality="it('admits equality',()=>expect(allowed(5)).toBe(true))\n";
const neighbor="it('admits above',()=>expect(allowed(6)).toBe(true))\n";
const lower="it('denies below',()=>expect(allowed(4)).toBe(false))\n";
const cases=[
  ['deletion','>',neighbor+lower],
  ['unchanged','>=',neighbor+lower],
  ['edited','>',equality.replace('true','false')+neighbor],
  ['addition','>=',equality+neighbor+lower]
];
try{
  for(const [id,op,body] of cases){
    const cwd=join(dir,id);
    mkdirSync(join(cwd,'src'),{recursive:true});
    function run(bin,args,expected=[0]){
      const r=spawnSync(bin,args,{cwd,env,timeout:90000,encoding:'utf8',maxBuffer:1024*1024});
      assert.ok(expected.includes(r.status),String(r.error??r.status)+' '+r.stderr.slice(-300));
      return r.stdout.trim();
    }
    const git=(...args)=>run('git',args);
    git('init','-q','--template=','-b','main');
    git('config','core.autocrlf','false');
    function revision(symbol,cases){
      writeFileSync(join(cwd,'src/threshold.js'),'export const allowed = x => x '+symbol+' 5\n');
      writeFileSync(join(cwd,suite),"import {allowed} from './threshold.js'\n"+cases);
      git('add','src');
      git('-c','user.email=test@example.org','-c','user.name=Fixture','commit','-qm','sample');
      const path=join(dir,id+'.json');
      run(process.execPath,[vitest,'run',suite,'--globals','--reporter=json','--outputFile='+path]);
      const tests=JSON.parse(readFileSync(path,'utf8'));
      assert.equal(tests.success,true);
      assert.equal(tests.numPassedTests,cases.split('\n').length-1);
      return git('rev-parse','HEAD');
    }
    const base=revision('>=',equality+neighbor),head=revision(op,body);
    let outcome=null;
    if(goalline){
      const goal=run(process.execPath,[goalline,'goalpost','--base',base,'--head',head,'--',process.execPath,vitest,'run','--globals','{files}'],[0,2]);
      outcome=goal.match(/\b(MOVED|HELD|BROKE|CRASHED|UNKNOWN|EMPTY)\s+src\/threshold\.test\.js/)?.[1];
      assert.ok(outcome,goal);
    }
    const lumi=(...args)=>JSON.parse(run(process.execPath,[cli,...args,'--json'],[0,2]));
    const report=lumi('pr-report','--base',base,'--brief');
    const scan=lumi('behavior','--base',base);
    let replay='outside scope';
    if(scan.candidates.length){
      const path=join(dir,'policy.json');
      writeFileSync(path,JSON.stringify({version:1,base,head,test:suite,expected:['admits equality']}));
      const result=lumi('behavior','--policy',path,'--runtime',runtime,'--trust-project');
      assert.equal(result.runs.length,4,JSON.stringify(result));
      assert.ok(Array.isArray(result.repeatedFailures));
      replay=result.verdict;
    }
    const expected={
      deletion:['REPLAY_REMOVAL','behavior-change'],
      unchanged:['REPLAY_REMOVAL','inconclusive'],
      edited:['REPLAY_EDIT','behavior-change'],
      addition:[null,'outside scope']
    };
    assert.deepEqual([report.nextCheck?.code??null,replay],expected[id]);
    console.log(JSON.stringify({id,ordinary:'passed',goalline:outcome,first:report.nextCheck?.code??null,replay}));
  }
}finally{rmSync(dir,{recursive:true,force:true});}
