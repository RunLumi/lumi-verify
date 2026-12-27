import {parseArgs} from 'node:util';
import {mkdtempSync,mkdirSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {rootOf,commit,clean,hash} from '../git.mjs';
import {VERSION} from '../verify.mjs';
import {inside} from '../trust-path.mjs';
import {plan,treeAt} from './plan.mjs';
import {examples} from './examples.mjs';
import {executor} from './runner.mjs';
import {measure,improve} from './loop.mjs';

const usage='mutate [--base REF | --all] [--file PATH] [--limit 1..50] [--budget-ms 1..600000] [--trust-project [--improve [--examples FILE] [--out DIR]]] [--json]';
function options(args){
  const bool=['all','trust-project','improve','json'];
  const keys=[...bool,'base','file','limit','budget-ms','out','examples'];
  const {values,tokens}=parseArgs({args,tokens:true,options:Object.fromEntries(
    keys.map(k=>[k,{type:bool.includes(k)?'boolean':'string'}]))});
  if(tokens.length!==Object.keys(values).length||Object.values(values).includes('')||values.base&&values.all||
    values.improve&&!values['trust-project']||(values.out||values.examples)&&!values.improve)throw Error(usage);
  function integer(k,def,max){
    const n=values[k]??String(def);
    if(!/^[1-9]\d*$/.test(n)||+n>max)throw Error(usage);
    return +n;
  }
  return {...values,trust:!!values['trust-project'],limit:integer('limit',6,50),budget:integer('budget-ms',180000,600000)};
}

function outside(root,path){
  const canonical=realpathSync(path);
  if(inside(root,canonical))throw Error('Use an existing directory outside the repository for temporary files and proposals');
  return canonical;
}

function emit(parent,source,report){
  const dir=mkdtempSync(join(parent,'lumi-proposal-'));
  try{
    const path=join(dir,report.runner.proposal);
    mkdirSync(dirname(path),{recursive:true});
    writeFileSync(path,source,{flag:'wx',mode:0o600});
    const target=report.runner.proposal;
    const lines=source.slice(0,-1).split('\n');
    const patch=['diff --git a/'+target+' b/'+target,'new file mode 100644','--- /dev/null','+++ b/'+target,
      '@@ -0,0 +1,'+lines.length+' @@',...lines.map(line=>'+'+line),''].join('\n');
    const patchPath=join(dir,'tests.patch');
    writeFileSync(patchPath,patch,{flag:'wx',mode:0o600});
    report.proposal={path,sha256:hash(source),patch:patchPath,patchSha256:hash(patch),reviewRequired:true};
    writeFileSync(join(dir,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx',mode:0o600});
  }catch(e){
    rmSync(dir,{recursive:true,force:true});
    delete report.proposal;
    throw e;
  }
}

async function execute(root,p,opts,report,deadline){
  if(!clean(root)||commit(root,'HEAD')!==p.head)return 'requires-clean-HEAD';
  const supplied=opts.examples?examples(root,opts.examples,p):null;
  if(supplied)report.examplesSha256=supplied.sha256;
  const parent=outside(root,tmpdir());
  const out=opts.out?outside(root,opts.out):parent;
  const temp=mkdtempSync(join(parent,'lumi-mutate-'));
  try{
    const {run,stats}=executor(root,temp,p.runner,deadline);
    report.runs=stats;
    let issue=await measure(run,p,report);
    if(!issue&&report.mutants.some(m=>m.status==='unknown'))issue='incomplete-mutants';
    if(!issue&&opts.improve&&report.mutants.some(m=>m.status==='survived')){
      if(!supplied&&p.reference==='unavailable')return 'history-unavailable';
      const prior=!supplied&&p.reference?treeAt(root,p.reference):null;
      issue=await improve(run,p,report,prior,supplied?.byPath);
    }
    const source=report.loop?.source;
    if(report.loop)delete report.loop.source;
    if(!clean(root)||commit(root,'HEAD')!==p.head)return 'checkout-changed';
    if(Date.now()>=deadline)return 'budget';
    if(issue)return issue;
    if(source)return {source,out};
  }finally{rmSync(temp,{recursive:true,force:true,maxRetries:3});}
}

async function inspect(opts){
  const start=Date.now();
  const report={schemaVersion:1,kind:'mutation-experiment',toolVersion:VERSION,node:process.version,
    platform:process.platform,mode:!opts.trust?'plan':opts.improve?'improve':'measure',advisory:true,
    limit:opts.limit,budgetMs:opts.budget,mutants:[],issues:[]};
  let output;
  try{
    const root=rootOf(process.cwd()),p=plan(root,opts);
    report.input={head:p.head,base:p.base,reference:p.reference,file:opts.file??null};
    report.runner=p.runner;
    report.eligible=p.total;
    report.omitted=p.omitted;
    report.mutants=p.sample.map(({offset,...site})=>({...site,status:'not-run'}));
    if(!p.runner)report.issues.push('unsupported-runner');
    if(!p.total)report.issues.push('no-eligible-sites');
    if(p.omitted.length)report.issues.push('omitted-files');
    if(!opts.trust)report.issues.push('discovery-only');
    else if(p.runner&&p.total){
      const result=await execute(root,p,opts,report,start+opts.budget);
      if(typeof result==='string')report.issues.push(result);
      else output=result;
    }
    if(p.sample.length<p.total)report.issues.push('sample-only');
    if(report.baseline?.skipped)report.issues.push('skipped-tests');
  }catch(e){
    report.issues.push('setup-error');
    report.detail=e.message.startsWith('Command failed')?'Check Git root, refs and local objects.':
      e instanceof SyntaxError?'Invalid project metadata.':e.message.slice(0,200);
  }
  if(report.loop&&!output){
    delete report.loop.source;
    report.loop.verified=[];
    delete report.loop.newlyDetected;
  }
  const count=status=>report.mutants.filter(m=>m.status===status).length;
  const killed=count('killed'),survived=count('survived');
  report.before={killed,survived,unknown:count('unknown'),notRun:count('not-run')};
  if(output){
    const delta=report.loop.newlyDetected.length;
    report.withProposal={killed:killed+delta,survived:survived-delta};
  }
  report.elapsedMs=Date.now()-start;
  report.verdict=report.issues.length?'inconclusive':survived?'survivors':'all-selected-killed';
  if(output)emit(output.out,output.source,report);
  return report;
}

function format(r){
  const rows=['Lumi Verify | '+r.verdict+' (advisory)',
    (r.runner?.name??'unknown runner')+' | '+r.mutants.length+' of '+(r.eligible??0)+' sites | '+r.elapsedMs+' ms'];
  if(r.input)rows.push('HEAD '+r.input.head.slice(0,12)+(r.input.base?' compared with '+r.input.base.slice(0,12):' | all eligible lines'));
  if(r.baseline)rows.push(r.baseline.passed+' tests passed, '+r.baseline.skipped+' skipped | '+r.before.killed+' killed, '+r.before.survived+' survived, '+r.before.unknown+' unknown');
  for(const m of r.mutants)rows.push(m.path+':'+m.line+':'+m.column+'  '+m.from+' → '+m.to+'  '+m.status+(m.reason?' ('+m.reason+')':'')+(r.withProposal&&r.loop.newlyDetected.includes(m.id)?' → detected with proposal':''));
  if(r.issues.length)rows.push(r.issues.join(', '));
  if(r.detail)rows.push(JSON.stringify(r.detail));
  if(r.mode==='plan'&&r.runner)rows.push('Add --trust-project to execute trusted code. Add --improve only for side-effect-free exports.');
  if(r.loop?.unresolved.length)rows.push(...r.loop.unresolved.map(m=>m.id+'  '+m.reason));
  if(!r.loop&&r.before.survived&&r.mode==='measure')rows.push('Add --improve to probe trusted, side-effect-free exports for focused tests.');
  if(r.withProposal)rows.push('With proposal | '+r.withProposal.killed+' killed, '+r.withProposal.survived+' survived');
  if(r.proposal)rows.push('Review '+r.loop.verified.length+' proposed tests at '+JSON.stringify(r.proposal.path)+' before adopting. Checkout unchanged.');
  if(r.proposal)rows.push('Patch '+JSON.stringify(r.proposal.patch));
  if(r.proposal&&r.runner.explicit?.length)rows.push('To adopt, include '+r.runner.proposal+' in the explicit node --test file list.');
  return rows.join('\n');
}

export async function mutate(args){
  if(args.length===1&&['--help','-h'].includes(args[0])){console.log(usage+'\nDiscovery only by default. Requires a clean Git checkout to execute.');return 0;}
  const opts=options(args),report=await inspect(opts);
  console.log(opts.json?JSON.stringify(report):format(report));
  return report.verdict==='inconclusive'?2:report.before.survived?1:0;
}
