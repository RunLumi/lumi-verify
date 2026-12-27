// Retrospective workload measurement only. Never checkout or run a sampled repo.
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';

const cli=fileURLToPath(new URL('../../bin/lumi-verify.mjs',import.meta.url));
const rows=readFileSync(new URL('./sample.jsonl',import.meta.url),'utf8').trim().split('\n').map(line=>JSON.parse(line));
const dirs=new Map([['honojs/hono',process.argv[2]],['fastify/fastify',process.argv[3]]]);
if(!process.argv[2]||!process.argv[3])throw Error('Pass Hono and Fastify Git working directories with the pinned commits.');
assert.equal(rows.length,200);
assert.equal(new Set(rows.map(row=>row.id)).size,200);
const results=[];
for(const {id,base,head} of rows){
  const cwd=dirs.get(id.split('#')[0]);
  assert.ok(cwd);
  const start=performance.now();
  const r=spawnSync(process.execPath,[cli,'pr-report','--base',base,'--head',head,'--brief','--json'],
    {cwd,timeout:30000,encoding:'utf8',maxBuffer:32768});
  const elapsedMs=Math.round(performance.now()-start);
  if(r.status!==0){results.push({id,elapsedMs,code:'error'});continue;}
  const report=JSON.parse(r.stdout);
  assert.equal(report.input.mergeBase,base);
  assert.equal(report.input.head,head);
  assert.equal(report.verdict,'inconclusive');
  results.push({id,elapsedMs,code:report.nextCheck?.code??'none',bytes:Buffer.byteLength(r.stdout),
    reviewSignals:report.summary.reviewSignals,replayFiles:report.summary.replayFiles});
}
const times=results.map(r=>r.elapsedMs).sort((a,b)=>a-b);
console.log(JSON.stringify({node:process.version,platform:process.platform,n:results.length,
  p50ms:times[Math.ceil(.5*times.length)-1],p95ms:times[Math.ceil(.95*times.length)-1],results},null,2));
if(results.some(r=>r.code==='error'))process.exitCode=1;
