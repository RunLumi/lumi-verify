import {spawnSync} from 'node:child_process';
import {git,hash,commit,filePatch,hunkLines} from '../git.mjs';
import {chooseBase} from '../review.mjs';
import {maskJavaScriptNonCode} from '../js-literals.mjs';

// Limit a source checkout before materializing any files. Read exact Git objects,
// never checkout filters, ignored builds, credentials or local edits.
export function treeAt(root,sha){
  const entries=git(root,['ls-tree','-rz',sha]).split('\0').filter(Boolean);
  if(!entries.length||entries.length>4000)throw Error('Expected a project of 1–4000 tracked files');
  // A documentation link is optional. Never materialize filesystem links.
  const files=entries.filter(e=>!/^120000 blob [0-9a-f]+\t[^/]+\.md$/i.test(e)).map(e=>{
    const m=/^100(644|755) blob ([0-9a-f]{40,64})\t([^\x00-\x1f:\\]+)$/.exec(e);
    if(!m||m[3].split('/').some(p=>!p||/^(?:\.{1,2}|\.git|node_modules)$/i.test(p)||/[ .]$/.test(p)))
      throw Error('Only regular, portable project files supported. Check for links or submodules.');
    return m;
  });
  const r=spawnSync('git',['cat-file','--batch'],{cwd:root,timeout:20000,maxBuffer:32*1024*1024,
    env:{PATH:process.env.PATH,GIT_CONFIG_NOSYSTEM:'1',GIT_NO_REPLACE_OBJECTS:'1',GIT_NO_LAZY_FETCH:'1'},
    input:files.map(m=>m[2]+'\n').join('')+'\n'});
  if(r.status!==0||r.error)throw Error('Git object read failed or project exceeds 32 MiB');
  let cursor=0;
  const tree=new Map();
  for(const [,mode,oid,path] of files){
    const end=r.stdout.indexOf(10,cursor);
    const [id,kind,len]=r.stdout.toString('ascii',cursor,end).split(' ');
    if(end<0||id!==oid||kind!=='blob'||!/^\d+$/.test(len)||tree.has(path))throw Error('Invalid Git object');
    cursor=end+2+Number(len);
    if(r.stdout[cursor-1]!==10)throw Error('Incomplete Git object');
    tree.set(path,{data:r.stdout.subarray(end+1,cursor-1),mode:mode==='755'?0o700:0o600});
  }
  return tree;
}

const ext=/\.(?:[cm]?js|[cm]?ts)$/;
const test=/(?:^|\/)(?:tests?|__tests__|specs?|integration-tests?|fixtures?|__fixtures__|mocks?|__mocks__)(?:\/|\.)|[._-](?:test|spec)\./i;
const excluded=/(?:^|\/)(?:bench|bin|benchmarks?|examples?|scripts?|coverage|build|dist|vendor|docs|node_modules|out|generated|\.([^/]+))(?:\/|$)|(?:\.test-d\.[cm]?ts|\.d\.[cm]?ts|\.min\.js|\.config\.\w+)$/i;
const valid=p=>/^[\w@./-]+$/.test(p)&&ext.test(p)&&!excluded.test(p);

export function discoverSuite(tree){
  let pkg;
  try{pkg=JSON.parse(tree.get('package.json')?.data.toString()??'{}');}catch{throw Error('Invalid package.json');}
  if(!pkg||typeof pkg!=='object')return null;
  const script=typeof pkg.scripts?.test==='string'?pkg.scripts.test.trim():'';
  const tests=[...tree.keys()].filter(p=>valid(p)&&test.test(p)).sort();
  const commands=script.split('&&').map(s=>s.trim());
  if(commands.filter(s=>/^(?:node --test|vitest)(?: |$)/.test(s)).length>1)return null;
  const node=commands.find(s=>/^node --test(?: [\w./-]+\.[cm]?js)*$/.test(s)&&
    s.split(' ').slice(2).every(p=>!p.startsWith('-')&&tree.has(p)));
  const vitest=commands.some(s=>/^vitest(?: run| --run)?$/.test(s));
  if(node&&vitest)return null;
  if(node||(!script&&tests.some(p=>/['"]node:test['"]/.test(tree.get(p).data.toString()))))
    return {name:'node',explicit:node?.split(' ').slice(2)??[],proposal:'lumi-generated.test.mjs'};
  if(vitest||(!script&&pkg.devDependencies?.vitest)){
    const example=tests.find(p=>/[._-](test|spec)\.\w+$/.test(p));
    const proposal=example?.replace(/[^/]+?([._-](?:test|spec)\.\w+)$/,'lumi-generated$1')??'lumi-generated.test.js';
    return {name:'vitest',proposal};
  }
  return null;
}

const operators=new Map(Object.entries({
  '>=':'>', '<=':'<','>':'>=','<':'<=','===':'!==','!==':'===','==':'!=','!=':'==',
  '&&':'||','||':'&&',true:'false',false:'true','+':'-','-':'+','*':'/','/':'*'
}));
const token=/>>>?=?|<<=?|=>|\+\+|--|\*\*|(?:\|\||&&|[+*/-])=|===|!==|==|!=|<=|>=|&&|\|\||\btrue\b|\bfalse\b|[<>+*/-]/g;
export function* sites(path,source,lines){
  const masked=maskJavaScriptNonCode(source);
  let start=0,n=0;
  for(const line of masked.split('\n')){
    n++;
    if((!lines||lines.has(n))&&!/\b(?:for|while|do|import|interface|type|declare)\b/.test(line)){
      for(const {0:from,index} of line.matchAll(token)){
        if(!operators.has(from))continue;
        const left=line.slice(Math.max(0,index-128),index).trimEnd(),right=line.slice(index+from.length,index+from.length+128).trimStart();
        if(/[+*/-]/.test(from)&&(!/[\w)\]]$/.test(left)||/\b(?:return|throw|yield|await|case|export|default)$/.test(left)||!/^[\w(]/.test(right)))continue;
        if((from==='true'||from==='false')&&(left.endsWith('.')||right.startsWith(':')&&!left.endsWith('?')))continue;
        const to=operators.get(from),offset=start+index;
        const id=hash(JSON.stringify([path,n,index,from,to])).slice(0,16);
        yield {id,path,line:n,column:index+1,offset,from,to};
      }
    }
    start+=line.length+1;
  }
}

export function plan(root,options){
  const head=commit(root,'HEAD');
  const selected=options.all||options.base?null:chooseBase(root);
  const inferred=selected?.sha&&selected.sha!==head?selected.sha:null;
  const base=options.base?commit(root,options.base):inferred;
  return planAt(root,options,base,head);
}

// The report reader must use the requested PR head, even when HEAD differs.
export function planAt(root,options,base,head){
  const tree=treeAt(root,head);
  let reference=base;
  if(!reference){
    try{reference=commit(root,head+'^');}catch{
      // A shallow boundary must not be mistaken for a new module.
      if(/^parent /m.test(git(root,['cat-file','-p',head]).split('\n\n')[0]))reference='unavailable';
    }
  }
  const runner=discoverSuite(tree);
  if(runner){
    const path=runner.proposal;
    let index=1;
    while(tree.has(runner.proposal))runner.proposal=path.replace(/lumi-generated(?=[._-])/,'lumi-generated-'+(++index));
  }
  const files=[],omitted=[];
  let total=0;
  const snap=base?{refs:[base,head]}:null;
  const changed=base?new Set(git(root,["diff","--no-renames","--no-ext-diff","--no-textconv","--name-only","-z",base,head,"--"]).split("\0")):null;
  for(const [path,{data}] of tree){
    if(changed&&!changed.has(path))continue;
    if(!valid(path)||test.test(path)||(options.file&&options.file!==path))continue;
    if(data.length>256*1024||!Buffer.from(data.toString()).equals(data)||data.includes(0)){omitted.push(path);continue;}
    const lines=snap?new Set(hunkLines(filePatch(root,snap,path)).added.map(l=>l.line)):null;
    if(lines&&!lines.size)continue;
    const list=[],math=[];
    for(const s of sites(path,data.toString(),lines)){
      total++;
      const group=/^[+*/-]$/.test(s.from)?math:list;
      if(group.length<options.limit)group.push(s);
    }
    if(list.length||math.length)files.push([...list,...math]);
  }
  const sample=[];
  // Interleave files so a single large module cannot monopolize the budget.
  for(let i=0;sample.length<Math.min(total,options.limit);i++){
    for(const f of files)if(f[i]){
      sample.push(f[i]);
      if(sample.length===options.limit)break;
    }
  }
  return {tree,runner,head,base,reference,omitted,total,sample};
}
