#!/usr/bin/env node
import {readFileSync,readSync} from 'node:fs';
import {compare,formatComparison} from '../src/compare.mjs';
import {agentStop} from '../src/agent-stop.mjs';
import {assessMutations,formatMutations} from '../src/mutations.mjs';
import {runMutation,formatMutationRun} from '../src/mutation-run.mjs';
import {runContracts,formatContracts} from '../src/contracts.mjs';
import {regressionProposal,formatRegressionProposal,regressionProposalStatus} from '../src/regression-proposal.mjs';
import {runProperties,formatProperties} from '../src/property.mjs';
import {plan,formatPlan} from '../src/plan.mjs';
import {runGate,formatGate} from '../src/gate.mjs';
import {review,formatReview} from '../src/review.mjs';
import {brief} from '../src/next-check.mjs';
import {prReport,formatPrReport} from '../src/pr-report.mjs';
import {discover,formatDiscovery} from '../src/discover.mjs';
import {testRun,formatTestRun} from '../src/test-run.mjs';
import {languageMatrix,formatLanguages} from '../src/languages.mjs';
import {assessCoverage,formatCoverage} from '../src/coverage.mjs';
import {manageAgentConfig} from '../src/agent-config.mjs';
import {verify,statusCode,format,VERSION} from '../src/verify.mjs';
import {manageGitHooks,pushHook} from '../src/hooks.mjs';
import {manageSkill} from '../src/init-skill.mjs';
import {parseArgs} from 'node:util';
const help='Lumi Verify '+VERSION+'\n\n  lumi-verify [plan] [--mode working|staged|range] [--base REF] [--head REF] [--json]\n  lumi-verify doctor [--head REF] [--json]\n  lumi-verify test-run --base REF [--head REF] [--project PATH] [--runner node|go] [--timeout-ms N] --trust-project [--json]\n  lumi-verify languages [--json]\n  lumi-verify regression-test --base-dir PATH --fixed-dir PATH --base REF --fixed REF --proposal PATH --trust-project [--timeout-ms N] [--json]\n  lumi-verify review [--base REF] [--brief] [--json]\n  lumi-verify pr-report --base REF [--head REF] [--report LCOV] [--mutations FILE] [--brief] [--json]\n  lumi-verify coverage --base REF [--head REF] --report LCOV [--json] [--advisory]\n  lumi-verify gate --base REF [--head REF] --policy PATH [--json]\n  lumi-verify check [--mode working|staged|range] [--base REF] [--head REF]\n                    [--policy PATH] [--json] [--advisory]\n  lumi-verify compare --base-dir PATH --head-dir PATH --base REF --head REF --policy PATH [--json]\n  lumi-verify mutate [--base REF | --all] [--file PATH] [--limit N] [--budget-ms N] [--trust-project [--improve [--examples FILE] [--out DIR]]] [--json]\n  lumi-verify mutations --base REF [--head REF] --report PATH [--json] [--advisory]\n  lumi-verify mutation-run --base REF [--head REF] --policy PATH [--json]\n  lumi-verify contract --base REF [--head REF] --policy PATH [--json]\n  lumi-verify property-run --base REF [--head REF] --policy PATH [--replay JSON] [--json]\n  lumi-verify agent-stop [--repair] < hook.json\n  lumi-verify init --git | --claude | --codex [--repair] [--dry-run]\n  lumi-verify uninstall --git | --claude | --codex [--dry-run]\n  lumi-verify init --skill [--target claude|codex|all] [--dry-run]\n  lumi-verify uninstall --skill [--target claude|codex|all] [--dry-run]\n\n  lumi-verify web --policy PATH --trust-project [--gate PATH --base REF] [--out DIR] [--json]\n  lumi-verify mcp [--policy PATH --trust-project]\n  lumi-verify behavior --base REF [--head REF] [--json]\n  lumi-verify behavior --policy PATH --runtime DIR --trust-project [--json]\nDefault: no network, LLM or repository command execution.\nExit 0 checks passed (or advisory), 1 failed check, 2 inconclusive/review, 3 error.';
async function main(args){
  const [command='plan',...rest]=args;
  if(command==='mutate')return (await import('../src/auto/index.mjs')).mutate(rest);
  if(command==='behavior')return (await import('../src/behavior.mjs')).behavior(rest);
  if(['web','mcp'].includes(command))return (await import('../src/runtime.mjs')).runtime(command,rest);
  if(['help','--help','-h'].includes(command)){console.log(help+'\nregression-test exit 0 means demonstrated fail/fix polarity; 1 means not demonstrated; 2 means inconclusive.');return 0;}
  if(command==='--version'){console.log(VERSION);return 0;}
  if(command==='languages'){
    if(rest.some(a=>a!=='--json')||rest.length>1)throw Error('Unknown option for languages');
    const matrix=languageMatrix();
    process.stdout.write(rest.length?JSON.stringify({schemaVersion:1,toolVersion:VERSION,kind:'language-support',languages:matrix},null,2)+'\n':formatLanguages(matrix));return 0;
  }
  if(command==='init'||command==='uninstall'){
    const [target,...flags]=rest;
    if(target==='--skill'){
      const {values}=parseArgs({args:flags,options:{target:{type:'string',multiple:true},'dry-run':{type:'boolean',multiple:true}}});
      if(Object.values(values).some(v=>v.length>1))throw Error('Duplicate skill option');
      const results=manageSkill({remove:command==='uninstall',target:values.target?.[0],dryRun:!!values['dry-run']});
      for(const r of results)console.log('Lumi Verify | '+r.state+' '+r.path);
      return 0;
    }
    if(target==='--git'&&!flags.length){console.log(manageGitHooks(process.cwd(),command==='uninstall'));return 0;}
    if(!['--claude','--codex'].includes(target)||flags.some(f=>!['--repair','--dry-run'].includes(f))||new Set(flags).size!==flags.length)throw Error('Select --git, --claude or --codex explicitly');
    const r=manageAgentConfig({agent:target.slice(2),remove:command==='uninstall',repair:flags.includes('--repair'),dryRun:flags.includes('--dry-run')});
    console.log('Lumi Verify | '+r.state+' '+r.path);if(target==='--codex'&&command==='init')console.log('Review and trust the exact hook using /hooks in Codex.');return 0;
  }
  if(command==='push-hook'){if(rest.length)throw Error('Unexpected arguments');pushHook(readFileSync(0,'utf8'));return 0;}
  if(command==='agent-stop'){
    if(rest.length>1||(rest.length===1&&rest[0]!=='--repair'))throw Error('Unexpected hook arguments');
    const chunks=[];let total=0;const buffer=Buffer.alloc(8192);
    while(total<=262144){const n=readSync(0,buffer,0,buffer.length,null);if(!n)break;chunks.push(Buffer.from(buffer.subarray(0,n)));total+=n;}
    console.log(JSON.stringify(agentStop(total>262144?'':Buffer.concat(chunks).toString('utf8'),{repair:rest.includes('--repair')})));return 0;
  }
  const maps={doctor:{'--head':'head'},'test-run':{'--base':'base','--head':'head','--project':'project','--runner':'runner','--timeout-ms':'timeoutMs'},'pr-report':{'--base':'base','--head':'head','--report':'reportPath','--mutations':'mutationReportPath'},review:{'--base':'base'},coverage:{'--base':'base','--head':'head','--report':'reportPath'},plan:{'--mode':'mode','--base':'base','--head':'head'},gate:{'--base':'base','--head':'head','--policy':'policyPath'},check:{'--mode':'mode','--base':'base','--head':'head','--policy':'policyPath'},compare:{'--base-dir':'baseDir','--head-dir':'headDir','--base':'base','--head':'head','--policy':'policyPath'},mutations:{'--base':'base','--head':'head','--report':'reportPath'},'mutation-run':{'--base':'base','--head':'head','--policy':'policyPath'},contract:{'--base':'base','--head':'head','--policy':'policyPath'},'property-run':{'--base':'base','--head':'head','--policy':'policyPath','--replay':'replay'}};
  maps['regression-test']={'--base-dir':'baseDir','--fixed-dir':'fixedDir','--base':'base','--fixed':'fixed','--proposal':'proposalPath','--timeout-ms':'timeoutMs'};
  if(!Object.hasOwn(maps,command))throw Error('Unknown command: '+command);
  const options={},flags={},map=maps[command];
  for(let i=0;i<rest.length;i++){
    const a=rest[i];
    if(a==='--trust-project'&&['test-run','regression-test'].includes(command)){if(options.trustProject)throw Error('Duplicate trust flag');options.trustProject=true;}
    else if(a==='--json'||a==='--advisory'||(a==='--brief'&&['pr-report','review'].includes(command))){if(flags[a])throw Error('Duplicate flag '+a);flags[a]=true;}
    else if(Object.hasOwn(map,a)){
      if(Object.hasOwn(options,map[a])||i+1===rest.length||rest[i+1].startsWith('--'))throw Error('Missing or duplicate option '+a);
      options[map[a]]=rest[++i];
    }else throw Error('Unknown option '+a);
  }
  if(command==='test-run'||command==='regression-test'){
    if(options.timeoutMs!==undefined){if(!/^\d+$/.test(options.timeoutMs))throw Error('Invalid timeout');options.timeoutMs=Number(options.timeoutMs);}
    if(command==='test-run'&&options.runner&&!['node','go'].includes(options.runner))throw Error('Select node or go');
  }
  if(['compare','mutation-run','contract','property-run','gate','test-run','regression-test'].includes(command)&&flags['--advisory'])throw Error('Execution gate does not support advisory override');
  const r=command==='doctor'?discover(options):command==='test-run'?testRun(options):command==='regression-test'?regressionProposal(options):command==='pr-report'?prReport(options):command==='review'?review(options):command==='coverage'?assessCoverage(options):command==='plan'?plan(options):command==='gate'?runGate(options):command==='compare'?compare(options):command==='mutations'?assessMutations(options):command==='mutation-run'?runMutation(options):command==='contract'?runContracts(options):command==='property-run'?runProperties(options):verify(options);
  const render=command==='doctor'?formatDiscovery:command==='test-run'?formatTestRun:command==='regression-test'?formatRegressionProposal:command==='pr-report'?formatPrReport:command==='review'?formatReview:command==='coverage'?formatCoverage:command==='plan'?formatPlan:command==='gate'?formatGate:command==='compare'?formatComparison:command==='mutations'?formatMutations:command==='mutation-run'?formatMutationRun:command==='contract'?formatContracts:command==='property-run'?formatProperties:format;
  const compact=!!flags['--brief'];
  process.stdout.write(flags['--json']?JSON.stringify(compact?brief(r):r,null,compact?0:2)+'\n':compact?render(r,true):render(r));
  if(command==='regression-test')return regressionProposalStatus(r);
  if(['plan','review','pr-report','doctor'].includes(command))return 0; // planning success, never verification approval
  return statusCode(r,{advisory:!!flags['--advisory']});
}
try{process.exitCode=await main(process.argv.slice(2));}catch(e){console.error('Lumi Verify error: '+JSON.stringify(e.message));process.exitCode=3;}
