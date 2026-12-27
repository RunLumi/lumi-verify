// Aggregate independently adjudicated, frozen pairs. Never infer ground truth from exit codes.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

function median(values){
  const a=values.sort((a,b)=>a-b),m=Math.floor(a.length/2);
  return !a.length?null:a.length%2?a[m]:(a[m-1]+a[m])/2;
}
export function score(rows){
  if(!Array.isArray(rows)||!rows.length)throw Error('Expected paired cases');
  const ids=new Set(),revisions=new Set(),splits=new Map();
  for(const r of rows){
    if(!r||!['defect','clean'].includes(r.label)||!['train','holdout'].includes(r.split)||
       ![r.id,r.repo,r.runtime,r.source].every(x=>typeof x==='string'&&x.trim())||
       !/^[a-f0-9]{40}$/.test(r.sha)||ids.has(r.id)||revisions.has(r.repo+'@'+r.sha)||
       (splits.has(r.repo)&&splits.get(r.repo)!==r.split))throw Error('Missing, duplicate or leaked case');
    ids.add(r.id);revisions.add(r.repo+'@'+r.sha);splits.set(r.repo,r.split);
    for(const key of ['ci','agent','lumi']){
      const v=r[key];
      if(!v||!['detected','clear','unknown'].includes(v.result)||!Number.isSafeInteger(v.ms)||v.ms<=0||
         !(v.tokens===null||(Number.isSafeInteger(v.tokens)&&v.tokens>=0)))throw Error('Incomplete observation');
    }
  }
  for(const r of rows){
    if(r.label==='clean'){
      if(!rows.some(d=>d.label==='defect'&&d.id===r.match&&r.repo===d.repo&&r.runtime===d.runtime))
        throw Error('Unmatched control');
    }else if(rows.filter(c=>c.label==='clean'&&c.match===r.id).length<2)throw Error('Missing controls');
  }
  const group=cases=>{
    const defects=cases.filter(r=>r.label==='defect'),clean=cases.filter(r=>r.label==='clean');
    const summary={defects:defects.length,clean:clean.length};
    for(const key of ['ci','agent','lumi']){
      const count=(a,result)=>a.filter(r=>r[key].result===result).length;
      summary[key]={caught:count(defects,'detected'),falseBlocks:count(clean,'detected'),
        unknownDefects:count(defects,'unknown'),unknownClean:count(clean,'unknown'),
        medianMs:median(cases.map(r=>r[key].ms)),medianTokens:median(cases.map(r=>r[key].tokens).filter(x=>x!==null)),
        missingTokens:cases.filter(r=>r[key].tokens===null).length};
    }
    summary.incremental=defects.filter(r=>r.lumi.result==='detected'&&r.agent.result==='clear'&&r.ci.result==='clear').length;
    summary.relativeGain=summary.agent.caught?summary.lumi.caught/summary.agent.caught-1:null;
    summary.medianOverhead=median(cases.map(r=>r.lumi.ms/r.agent.ms-1));
    return summary;
  };
  return {scope:'Submitted labels only. Independent review, eligibility and freeze must be verified separately.',
    train:group(rows.filter(r=>r.split==='train')),holdout:group(rows.filter(r=>r.split==='holdout'))};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  console.log(JSON.stringify(score(JSON.parse(readFileSync(process.argv[2],'utf8'))),null,2));
