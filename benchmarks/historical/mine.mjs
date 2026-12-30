// Offline history reader. Only git object commands on reviewed local clones.
// No checkout, package manager, hook, test, model, or network operation.
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {hash,hunkLines} from '../../src/git.mjs';

const sha=s=>typeof s==='string'&&/^[0-9a-f]{40}$/.test(s);
const code=/\.[cm]?[jt]sx?$/;
const tests=/(?:^|\/)(?:tests?|__tests__|specs?)\/|[./_-](?:test|spec)\.[cm]?[jt]sx?$/;
const validPath=p=>/^[\w@./-]+$/.test(p)&&p.split('/').every(x=>x&&x!=='.'&&x!=='..');
const flags=['--no-ext-diff','--no-textconv','--no-color','--no-renames','--no-indent-heuristic','--diff-algorithm=myers'];
function read(cwd,...args){
  return execFileSync('git',['--no-pager','--literal-pathspecs','-c','core.fsmonitor=false',...args],{
    cwd,timeout:20000,maxBuffer:16*1024*1024,stdio:'pipe',
    env:{PATH:process.env.PATH,SystemRoot:process.env.SystemRoot,GIT_CONFIG_NOSYSTEM:'1',
      GIT_NO_LAZY_FETCH:'1',GIT_OPTIONAL_LOCKS:'0',GIT_NO_REPLACE_OBJECTS:'1',GIT_TERMINAL_PROMPT:'0',LC_ALL:'C'}
  });
}
function pullNumber(subject){
  return /\(#(\d+)\)\s*$/.exec(subject)?.[1]??/^Merge pull request #(\d+)\b/.exec(subject)?.[1];
}
function entry(subject){
  const n=pullNumber(subject);
  return n&&/\b(?:fix|fixes|fixed|revert|reverts|regression)\b/i.test(subject)?Number(n):null;
}

export function fileClass(path){
  if(typeof path!=='string'||!validPath(path))throw Error('Invalid changed path');
  if(!code.test(path))return 'other';
  if(tests.test(path))return 'test';
  return /(^|\/)(?:docs|fixtures|examples|benchmarks|scripts|dist)\/|\.d\.ts$|\.config\./.test(path)?'other':'source';
}

// PR statistics use the branch merge base. Historical replay uses the first
// parent of the actual merge. These can differ even for a squash merge.
export function inspectPull(root,repository,number,{pr_base,pr_head,fixed_merge}){
  if(!/^[-\w.]+\/[-\w.]+$/.test(repository)||!validPath(repository)||![pr_base,pr_head,fixed_merge].every(sha))
    throw Error('Invalid PR pin');
  const cwd=join(root,repository);
  const [parents,subject]=read(cwd,'show','-s','--format=%P%n%s',fixed_merge,'--').toString().split('\n');
  const parent=parents.split(' ')[0];
  if(!sha(parent)||Number(pullNumber(subject))!==number)throw Error('Missing first parent or mismatched merge PR');
  const base=read(cwd,'merge-base','--all',pr_base,pr_head).toString().trim();
  if(!sha(base))throw Error('Ambiguous PR merge base');
  const stats=read(cwd,'diff',...flags,'--numstat','-z',base,pr_head,'--').toString();
  const files=[], rows=stats.split('\0').filter(Boolean);
  let additions=0,deletions=0;
  for(const row of rows){
    const match=/^(\d+)\t(\d+)\t([^\t\n]+)$/.exec(row);
    if(!match)throw Error('Unsupported PR file statistics');
    additions+=Number(match[1]);
    deletions+=Number(match[2]);
    files.push(match[3]);
  }
  return {parent,additions,deletions,files:files.sort()};
}

// One bounded object read per repository. Header records start with @ and
// numstat records with a count. NUL framing keeps path contents out of headers.
export function firstParentChanges(cwd,tip,limit){
  if(!sha(tip)||!Number.isInteger(limit)||limit<1||limit>201)throw Error('Invalid history bounds');
  const log=read(cwd,'log','--first-parent','--diff-merges=first-parent','--no-show-signature',
    ...flags,'-'+limit,'--format=@%H %P%x09%ct%x09%s','--numstat','-z',tip,'--').toString();
  const changes=[];
  for(const record of log.split('\0')){
    if(!record)continue;
    if(record.startsWith('@')){
      const header=/^@([a-f0-9]{40}) ([a-f0-9 ]+)\t(\d+)\t(.*)$/s.exec(record);
      if(!header)throw Error('Missing parent or incomplete history');
      const [,commit,parents,seconds,subject]=header;
      const pr=Number(pullNumber(subject));
      changes.push({commit,parent:parents.split(' ')[0],seconds:Number(seconds),
        pr:Number.isSafeInteger(pr)&&pr>0?pr:null,subject,files:[],additions:0,deletions:0,unsupported:false});
      continue;
    }
    const row=changes.at(-1);
    const stat=/^\n?(\d+)\t(\d+)\t([^\t\n]+)$/.exec(record);
    if(!stat||!validPath(stat[3])){row.unsupported=true; continue}
    row.additions+=Number(stat[1]);
    row.deletions+=Number(stat[2]);
    row.files.push(stat[3]);
  }
  if(changes.length!==limit||changes[0].commit!==tip||changes.some((c,i)=>i&&c.commit!==changes[i-1].parent))
    throw Error('Incomplete first-parent history');
  return changes;
}

// Suggestions only. Confirm each actual merged PR and its exact merge SHA
// with the hosting service before adding it to the reviewed input list.
export function discover(cwd,tip){
  if(!sha(tip))throw Error('Pin a full tip SHA');
  const log=read(cwd,'log','--first-parent','-500','--format=%H %s',tip,'--').toString();
  const leads=[];
  for(const row of log.trimEnd().split('\n')){
    const fixed=row.slice(0,40),fix_pr=entry(row.slice(41));
    if(fix_pr)leads.push({fixed,fix_pr});
  }
  return leads;
}

export function validateInputs(inputs){
  if(!Array.isArray(inputs)||!inputs.length||inputs.length>200)throw Error('Invalid input set');
  const seen=new Set();
  for(const row of inputs){
    const {repository,fix_pr,fixed,pr_head,merged_at}=row;
    if(typeof repository!=='string'||!/^[-\w.]+\/[-\w.]+$/.test(repository)||!validPath(repository)||
       /^(?:honojs|fastify|d3)\/|\/(?:hono|fastify|d3(?:-|$))/i.test(repository)||
       !Number.isSafeInteger(fix_pr)||fix_pr<=0||!sha(fixed)||!sha(pr_head)||
       typeof merged_at!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(merged_at)||!Number.isFinite(Date.parse(merged_at)))
      throw Error('Invalid or excluded upstream record');
    for(const key of [repository.toLowerCase()+'#'+fix_pr,fixed]){
      if(seen.has(key))throw Error('Duplicate upstream record');
      seen.add(key);
    }
  }
}

export function extract(root,row){
  validateInputs([row]);
  const {repository,fix_pr,fixed}=row,cwd=join(root,repository);
  const [parents,subject]=read(cwd,'show','-s','--format=%P%n%s',fixed,'--').toString().split('\n');
  const base=parents.split(' ')[0];
  if(!sha(base)||entry(subject)!==fix_pr)throw Error('Expected first parent and matching fix PR');
  const files=read(cwd,'diff',...flags,'--name-only','--diff-filter=AM','-z',base,fixed,'--').toString().split('\0').filter(Boolean);
  if(files.length>100)throw Error('Fix too broad');
  const paths=files.filter(p=>validPath(p)&&code.test(p));
  const source_paths=paths.filter(p=>fileClass(p)==='source');
  if(!source_paths.length)throw Error('No runtime source change');
  const pkg=JSON.parse(read(cwd,'cat-file','blob',fixed+':package.json'));
  const vitest=Boolean(pkg.devDependencies?.vitest||pkg.dependencies?.vitest||/\bvitest\b/.test(pkg.scripts?.test));
  const regression=[];
  for(const path of paths.filter(p=>tests.test(p))){
    const diff=read(cwd,'diff',...flags,'--full-index','--src-prefix=a/','--dst-prefix=b/','--unified=0',base,fixed,'--',path);
    const added=hunkLines(diff.toString()).added;
    const titles=added.filter(x=>/^\s*(?:it|test)\s*\(\s*['"\x60]/.test(x.text)).map(x=>x.line);
    if(!titles.length||!added.some(x=>/\b(?:expect\s*\(|assert[.(]|t\.(?:ok|equal|same)\()/.test(x.text)))continue;
    const file=read(cwd,'cat-file','blob',fixed+':'+path);
    const runner=/['"]node:test['"]/.test(file.toString())?'node:test':vitest?'vitest':null;
    if(!runner)continue;
    regression.push({path,runner_hint:runner,added_test_lines:titles,file_sha256:hash(file),test_patch_sha256:hash(diff)});
  }
  if(!regression.length)throw Error('No added named test with assertion evidence');
  const locks=read(cwd,'ls-tree','--name-only','-z',fixed,'--','pnpm-lock.yaml','package-lock.json','yarn.lock').toString().split('\0').filter(Boolean);
  const lockfiles=locks.map(path=>({path,sha256:hash(read(cwd,'cat-file','blob',fixed+':'+path))}));
  return {id:repository+'#'+fix_pr,provenance:{...row,url:'https://github.com/'+repository+'/pull/'+fix_pr},
    revisions:{buggy_candidate:base,fixed},source_paths,regression,
    prerequisites:{node:pkg.engines?.node??null,package_manager:pkg.packageManager??null,lockfiles},
    introducing_pr:null,original_ci:'unknown',reproduced:false,matched_controls:[],split:'training',eligible_for_scoring:false};
}

export function build(root,inputs){
  validateInputs(inputs);
  // Fail the entire build on a missing object. Never silently shrink a cohort.
  const cases=inputs.map(row=>extract(root,row));
  return {schema_version:1,milestone:'A0',status:'unscored',inputs_sha256:hash(JSON.stringify(inputs)),
    cases_sha256:hash(JSON.stringify(cases)),cases};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [command,dir,tip,...rest]=process.argv.slice(2);
  if(!dir||rest.length||!(command==='discover'&&tip||command==='build'&&!tip))
    throw Error('Usage: mine.mjs discover CLONE TIP_SHA | mine.mjs build CLONES_ROOT');
  const result=command==='discover'?discover(dir,tip):build(dir,JSON.parse(readFileSync(new URL('./inputs.json',import.meta.url))));
  console.log(JSON.stringify(result,null,2));
}
