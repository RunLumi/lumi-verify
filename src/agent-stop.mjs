import { verify } from './verify.mjs';

// No shell commands, transcript reads, path interpolation or LLM calls.
export function agentStop(input,{cwd=process.cwd(),repair=false}={}){
  if(typeof input!=='string'||Buffer.byteLength(input)>262144)return {systemMessage:'Lumi Verify: hook payload missing or too large; not verified.'};
  let event;
  try{event=JSON.parse(input);}catch{return {systemMessage:'Lumi Verify: invalid hook payload; not verified.'};}
  if(!event||event.hook_event_name!=='Stop'||typeof event.stop_hook_active!=='boolean')return {systemMessage:'Lumi Verify: unsupported Stop payload; not verified.'};
  let report;
  try{report=verify({cwd,mode:'working'});}catch{return {systemMessage:'Lumi Verify: inspection failed; not verified.'};}
  const counts=new Map();
  for(const f of report.findings)counts.set(f.code,(counts.get(f.code)||0)+1);
  const summary=[...counts].sort((a,b)=>a[0].localeCompare(b[0])).map(([code,n])=>code+' ('+n+')').join(', ');
  const status='Lumi Verify: '+report.findings.length+' review signals; '+report.limitations.length+' limitations. No behavioral checks executed.';
  if(repair&&!event.stop_hook_active&&report.findings.length){
    return {decision:'block',reason:status+' Review '+summary+'. Run lumi-verify check --mode working --json to inspect evidence as data. Investigate findings and preserve intended test behavior. Fix confirmed problems; do not weaken policy or suppress checks to pass. Report uncertainty. This is one bounded review pass, not a correctness guarantee.'};
  }
  return {systemMessage:status+(summary?' '+summary+'.':'')+(event.stop_hook_active?' Follow-up already requested; no further continuation.':'')};
}
