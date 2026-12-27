import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

export const laya='891102d372688fc2a094dac56a384bc537b87c63f21f9f3dac0be2b7cbc8d86c';
const answers=['yes','no','unsure'];
function index(rows,sample,validate){
  const map=new Map();
  for(const r of rows){
    if(!r||map.has(r.id)||!sample.has(r.id)||sample.get(r.id).digest!==r.digest||!validate(r))
      throw Error('Invalid, duplicate, stale or out-of-sample evidence');
    map.set(r.id,r);
  }
  return map;
}
export function decision(row,prediction,threshold){
  const flags=[...row.rules];
  const abstain=!Number.isFinite(threshold)||threshold<=0||threshold>1||!prediction||
    !Number.isFinite(prediction.confidence)||prediction.confidence>1||!answers.includes(prediction.answer)||
    prediction.reason!=='scored'||prediction.answer==='unsure'||prediction.confidence<threshold;
  if(!abstain&&prediction.answer==='yes')flags.push('MODEL_REVIEW');
  return {flags,abstain,verdict:flags.length?'review':'inconclusive'};
}
export function compare(rows,labels,arms,split){
  if(!['calibration','evaluation'].includes(split))throw Error('Select a split explicitly');
  const sample=new Map(rows.map(r=>[r.id,r]));
  if(sample.size!==rows.length||new Set(rows.map(r=>r.head)).size!==rows.length)throw Error('Repeated sample');
  const subset=rows.filter(r=>r.split===split);
  if(!subset.length)throw Error('Missing split');
  if(new Set(arms.map(a=>a.name)).size!==arms.length||arms.some(a=>a.name==='rules'))
    throw Error('Duplicate or reserved arm name');
  const truth=index(labels,sample,r=>answers.includes(r.label));
  const results=[];
  for(const arm of [{name:'rules'},...arms]){
    const base=arm.name==='rules';
    if(!base&&(!Number.isFinite(arm.threshold)||arm.threshold<=0||arm.threshold>1||
        !['laya','jev'].includes(arm.name)||!(arm.name==='laya'?arm.model===laya:typeof arm.model==='string'&&/^jev[-.][a-z0-9.-]{1,64}$/i.test(arm.model))))
      throw Error('Invalid model identity or threshold');
    const preds=index(arm.predictions??[],sample,r=>r.model===arm.model&&answers.includes(r.answer)&&
      Number.isFinite(r.confidence)&&r.confidence>=0&&r.confidence<=1&&
      ['scored','truncated','oversize','unavailable'].includes(r.reason));
    const stats={arm:arm.name,model:arm.model,threshold:arm.threshold,n:subset.length,flags:0,added:0,
      abstentions:0,missing:0,unlabeled:0,ambiguous:0,positive:0,negative:0,trueFlags:0,falseFlags:0,misses:0};
    for(const r of subset){
      const p=preds.get(r.id);
      const d=decision(r,p,arm.threshold);
      const flag=d.flags.length>0;
      if(flag)stats.flags++;
      if(flag&&!r.rules.length)stats.added++;
      if(!base&&d.abstain)stats.abstentions++;
      if(!base&&!p)stats.missing++;
      const label=truth.get(r.id)?.label;
      if(!label)stats.unlabeled++;
      else if(label==='unsure')stats.ambiguous++;
      else if(label==='yes'){
        stats.positive++;
        if(flag)stats.trueFlags++;else stats.misses++;
      }else{
        stats.negative++;
        if(flag)stats.falseFlags++;
      }
    }
    const known=stats.trueFlags+stats.falseFlags;
    stats.precision=known?stats.trueFlags/known:null;
    stats.recall=stats.positive?stats.trueFlags/stats.positive:null;
    stats.falsePositiveRate=stats.negative?stats.falseFlags/stats.negative:null;
    stats.falsePerCatch=stats.trueFlags?stats.falseFlags/stats.trueFlags:null;
    if(!base){
      const baseline=results[0];
      stats.additionalCatches=stats.trueFlags-baseline.trueFlags;
      stats.additionalFalseFlags=stats.falseFlags-baseline.falseFlags;
      stats.relativeNoiseReduction=baseline.falsePerCatch>0&&stats.falsePerCatch!==null?
        1-stats.falsePerCatch/baseline.falsePerCatch:null;
    }
    results.push(stats);
  }
  return {split,scope:'Advisory PR flags only. Unlabeled and ambiguous cases excluded from quality rates.',results};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [split,labels,local,threshold,hosted,version,hostedThreshold]=process.argv.slice(2);
  const load=file=>file&&file!=='-'?readFileSync(file,'utf8').trim().split('\n').filter(Boolean).map(s=>JSON.parse(s)):[];
  const arms=[];
  if(local&&local!=='-')arms.push({name:'laya',model:laya,predictions:load(local),threshold:Number(threshold)});
  if(hosted)arms.push({name:'jev',model:version,predictions:load(hosted),threshold:Number(hostedThreshold)});
  console.log(JSON.stringify(compare(load(new URL('sample.jsonl',import.meta.url)),load(labels),arms,split),null,2));
}
