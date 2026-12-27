import {hash} from '../git.mjs';
import {render,title,witness} from './proposals.mjs';

const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const names=tests=>tests.map(title).sort();

function check(result,baseline,tests=[]){
  return result.reason??(result.signature!==baseline.signature?'test-inventory-changed':
    !same(result.generated,names(tests))?'generated-tests-missing':null);
}

// Keep the original result immutable. A proposal can never turn a survivor
// into a pass for the submitted suite.
export async function measure(run,plan,report){
  const {tree,sample}=plan;
  const baseline=await run(tree);
  if(baseline.reason||baseline.failures.length)return 'baseline-'+(baseline.reason??'failed');
  const repeat=await run(tree);
  if(check(repeat,baseline)||repeat.failures.length)return 'baseline-'+(repeat.reason??'unstable');
  report.baseline={passed:baseline.count,skipped:baseline.skipped,inventory:baseline.signature};
  for(const [i,site] of sample.entries()){
    const row=report.mutants[i];
    const first=await run(tree,{site});
    let error=check(first,baseline);
    if(!error){
      const second=await run(tree,{site});
      error=check(second,baseline)??(!same(first.failures,second.failures)?'unstable-result':null);
    }
    if(error){
      Object.assign(row,{status:'unknown',reason:error});
      if(error==='budget')return error;
    }else{
      row.status=first.failures.length?'killed':'survived';
      row.failedAssertions=first.failures.length;
      if(first.failures.length)row.failureDigest=hash(JSON.stringify(first.failures));
    }
  }
  return null;
}

export async function improve(run,plan,report,prior,examples){
  const {tree,sample,runner}=plan;
  const before=report.mutants;
  const baseline={signature:report.baseline.inventory};
  const tests=[];
  const pending=sample.filter((s,i)=>before[i].status==='survived');
  const loop=report.loop={attempts:0,unresolved:[],verified:[]};
  for(const site of pending){
    // Reuse a previous test when it already detects this mutant.
    if(tests.length){
      const replay=await run(tree,{source:render(runner,tests),site});
      const error=check(replay,baseline,tests);
      if(error||replay.failures.length!==replay.killedBy.length)return error??'original-result-changed';
      if(replay.killedBy.length)continue;
    }
    const choices=examples?(examples.get(site.path)?.map(w=>({...w,site}))??{reason:'no-external-example'}):
      await witness(run,tree,prior,site);
    let reason=choices.reason??(choices.length?'candidate-unconfirmed':'no-distinguishing-input');
    for(const candidate of choices.reason?[]:choices){
      loop.attempts++;
      const batch=[...tests,candidate],source=render(runner,batch);
      const green=await run(tree,{source});
      const greenError=check(green,baseline,batch);
      if(greenError||green.failures.length){
        reason=greenError??'candidate-failed-original';
        continue;
      }
      const red=await run(tree,{source,site});
      const redError=check(red,baseline,batch);
      if(redError||red.failures.length!==red.killedBy.length||!red.killedBy.includes(title(candidate))){
        reason=redError??'candidate-missed-target';
        continue;
      }
      tests.push(candidate);
      reason=null;
      break;
    }
    if(reason)loop.unresolved.push({id:site.id,reason});
  }
  if(!tests.length)return null;
  // Independent confirmation on the complete proposed suite, including
  // previously killed mutants. Withhold the entire file on any drift.
  const source=render(runner,tests);
  const control=await run(tree,{source});
  const error=check(control,baseline,tests);
  if(error||control.failures.length)return error??'confirmation-failed-original';
  const detected=[];
  for(const [i,site] of sample.entries()){
    const result=await run(tree,{site,source});
    const drift=check(result,baseline,tests);
    if(drift)return drift;
    const original=result.failures.filter(k=>JSON.parse(k)[0]!==runner.proposal);
    if(original.length!==before[i].failedAssertions||
       (original.length&&hash(JSON.stringify(original))!==before[i].failureDigest))return 'original-result-changed';
    const target=tests.find(w=>w.site.id===site.id);
    if(target&&!result.killedBy.includes(title(target)))return 'confirmation-missed-target';
    if(before[i].status==='survived'&&result.killedBy.length)detected.push(site.id);
  }
  loop.verified=tests.map(w=>({id:w.site.id,basis:w.basis,export:w.name,property:w.property??null}));
  loop.unresolved=loop.unresolved.filter(w=>!detected.includes(w.id));
  loop.newlyDetected=detected;
  loop.source=source;
  return null;
}
