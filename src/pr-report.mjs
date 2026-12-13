import {git,rootOf,commit} from './git.mjs';
import {plan} from './plan.mjs';
import {assessCoverage} from './coverage.mjs';
import {VERSION} from './verify.mjs';

export function prReport({cwd=process.cwd(),base,head='HEAD',reportPath}={}){
  if(!base)throw Error('pr-report requires an explicit --base');
  const root=rootOf(cwd),target=commit(root,base),revision=commit(root,head);
  const bases=git(root,['merge-base','--all',target,revision]).trim().split(/\s+/);
  if(bases.length!==1||!/^[0-9a-f]{40}(?:[0-9a-f]{24})?$/.test(bases[0]))throw Error('A unique merge base is required; fetch full history and review ambiguous ancestry.');
  const p=plan({cwd:root,mode:'range',base:bases[0],head:revision});
  const c=reportPath?assessCoverage({cwd:root,base:bases[0],head:revision,reportPath}):null;
  const limitations=[...p.limitations,...(c?.limitations??['No coverage report supplied.'])];
  if(c&&c.input.sha256!==p.input.sha256)throw Error('Plan and coverage inputs differ; regenerate the report.');
  return {schemaVersion:1,toolVersion:VERSION,kind:'pr-review',verdict:'inconclusive',
    scope:'Advisory PR review. No application tests executed and no approval to merge.',
    input:{baseTarget:target,mergeBase:bases[0],head:revision,sha256:p.input.sha256},
    plan:p,coverage:c,limitations};
}
// Encode untrusted filenames and text, including Markdown metacharacters,
// table delimiters, mentions, HTML, bidi controls and line breaks.
const literal=s=>'<code>'+JSON.stringify(String(s).slice(0,512))
  .replace(/[&<>|@#\x60*_[\]~!():\\\u202a-\u202e\u2066-\u2069]/g,c=>'&#'+c.charCodeAt(0)+';')+'</code>';
export function formatPrReport(r){
  const p=r.plan,c=r.coverage;
  const out=['## Lumi Verify — PR verification plan','',
    '**Advisory only.** No application tests executed. This is not a merge approval.','',
    p.summary.changed+' changed paths · '+p.summary.highPriority+' high-priority paths · '+p.findings.length+' integrity review signals','',
    'Merge base: '+literal(r.input.mergeBase.slice(0,12))+' · Head: '+literal(r.input.head.slice(0,12)),'',
    '### What to verify','',
    '| Priority | Changed path | Suggested check |','| --- | --- | --- |'];
  for(const x of p.items.slice(0,20)){
    const candidates=x.testCandidates.length?' Candidate tests: '+x.testCandidates.map(literal).join(', '):'';
    out.push('| '+x.priority+' | '+literal(x.path)+' | '+x.recommendation+candidates+' |');
  }
  if(!p.items.length)out.push('| — | No changed paths | No correctness claim |');
  if(p.items.length>20)out.push('','Additional paths omitted: '+(p.items.length-20)+'. Use the JSON report for all paths.');
  out.push('','### Test integrity','');
  if(!p.findings.length)out.push('No integrity signals in the inspected diff; semantic weakening can still be missed.');
  for(const f of p.findings.slice(0,20))out.push('- '+literal(f.code)+' '+literal(f.path)+' — '+f.message);
  if(p.findings.length>20)out.push('- Additional signals omitted: '+(p.findings.length-20)+'.');
  if(c){
    const t=c.totals;
    out.push('','### Imported changed-line coverage','',
      t.hitLines+'/'+t.mappedLines+' mapped changed lines reported covered · '+t.missedLines+' reported misses · '+t.unmappedLines+' unmapped lines.',
      '', 'Unmapped lines are not evidence of either coverage or a missing test. The report may be stale.');
    for(const x of c.files.filter(x=>x.missedLines||x.unmappedLines).slice(0,12))
      out.push('- '+literal(x.path)+': reported misses '+(x.missed.join(', ')||'none')+'; unmapped '+(x.unmapped.join(', ')||'none')+(x.lineListsTruncated?' (truncated)':''));
  }
  out.push('','### Evidence limits','');
  for(const l of r.limitations.slice(0,10))out.push('- '+literal(l));
  if(r.limitations.length>10)out.push('- More limitations in the JSON report.');
  out.push('','**Next:** review the suggested checks, execute the existing test suite, and use independently maintained acceptance, property or mutation policies for stronger evidence.');
  return out.join('\n')+'\n';
}
