import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync,readFileSync } from 'node:fs';
import { join } from 'node:path';
export const hash = data => createHash('sha256').update(data).digest('hex');
export function git(cwd,args,encoding='utf8',input){
  const env={...process.env,GIT_OPTIONAL_LOCKS:'0',GIT_TERMINAL_PROMPT:'0'};
  for(const name of ['GIT_DIR','GIT_WORK_TREE','GIT_INDEX_FILE','GIT_COMMON_DIR','GIT_PREFIX','GIT_OBJECT_DIRECTORY','GIT_ALTERNATE_OBJECT_DIRECTORIES'])delete env[name];
  return execFileSync('git',['--no-pager','--literal-pathspecs',...args],{
    cwd,encoding,maxBuffer:16*1024*1024,timeout:20000,
    stdio:[input===undefined?'ignore':'pipe','pipe','pipe'],env,...(input===undefined?{}:{input})
  });
}
// Read several committed blobs in one Git process. Returns path -> text, or
// null for a blob that is missing, too large or outside the shared budget.
export function blobs(cwd,sha,files,maxEach=1000000,maxTotal=12*1024*1024){
  const out=new Map(files.map(file=>[file.path,null]));let budget=maxTotal;
  const wanted=files.filter(file=>{
    if(!Number.isSafeInteger(file.size)||file.size>maxEach||file.size>budget||/[\r\n]/.test(file.path))return false;
    budget-=file.size;return true;
  });
  if(!wanted.length)return out;
  const raw=git(cwd,['cat-file','--batch'],null,wanted.map(file=>sha+':'+file.path+'\n').join(''));
  let cursor=0;
  for(const file of wanted){
    const end=raw.indexOf(10,cursor);
    if(end<0)break;
    const header=/^[0-9a-f]+ blob (\d+)$/.exec(raw.toString('latin1',cursor,end));
    if(!header){cursor=end+1;continue;}
    const start=end+1,stop=start+Number(header[1]);
    if(stop>raw.length)break;
    out.set(file.path,raw.toString('utf8',start,stop));
    cursor=stop+1;
  }
  return out;
}
export const rootOf=cwd=>git(cwd,['rev-parse','--show-toplevel']).replace(/\r?\n$/,'');
export function commit(cwd,ref){
  if(typeof ref!=='string'||!ref||ref.startsWith('-'))throw Error('Invalid revision');
  return git(cwd,['rev-parse','--verify','--end-of-options',ref+'^{commit}']).trim();
}
export const clean=cwd=>git(cwd,['status','--porcelain=v1','-z','--untracked-files=all']).length===0;
const flags=['--no-ext-diff','--no-textconv','--no-renames','--no-color','--ignore-submodules=none','--submodule=short'];
export function snapshot(cwd,{mode='working',base,head}={}){
  if(!['working','staged','range'].includes(mode))throw Error('Invalid mode');
  if(mode!=='range'&&(base||head))throw Error('Base/head require range mode');
  if(mode==='range'&&!base)throw Error('Range requires --base');
  const current=commit(cwd,'HEAD'),baseSha=mode==='range'?commit(cwd,base):current;
  const headSha=mode==='range'?commit(cwd,head||'HEAD'):null;
  const refs=mode==='range'?[baseSha,headSha]:mode==='staged'?['--cached',baseSha]:[baseSha];
  const fields=git(cwd,['diff',...flags,'--name-status','-z',...refs,'--']).split('\0');fields.pop();
  if(fields.length%2||fields.length>4000)throw Error('Unsupported diff size or format');
  const changes=[];
  for(let i=0;i<fields.length;i+=2)changes.push({status:fields[i],path:fields[i+1]});
  const patch=git(cwd,['diff',...flags,'--binary','--full-index','--unified=0',...refs,'--'],null);
  const untracked=mode==='working'?git(cwd,['ls-files','--others','--exclude-standard','-z']).split('\0').filter(Boolean):[];
  return {mode,current,baseSha,headSha,refs,changes,untracked,digest:hash(Buffer.concat([Buffer.from(JSON.stringify([mode,baseSha,headSha,untracked])),patch]))};
}
export function filePatch(cwd,snap,path){
  return git(cwd,['diff',...flags,'--unified=0',...snap.refs,'--',path]);
}
export function changedFileText(cwd,snap,path,status,side){
  if((side==='base'&&(status==='A'||status==='?'))||(side==='head'&&status==='D'))return undefined;
  try{
    if(side==='base'||snap.mode==='range')return git(cwd,['show',`${side==='base'?snap.baseSha:snap.headSha}:${path}`]);
    if(snap.mode==='staged')return git(cwd,['show',`:${path}`]);
    const file=join(cwd,path);
    if(!lstatSync(file).isFile())return null;
    return readFileSync(file,'utf8');
  }catch{return null;}
}
export function hunkLines(patch){
  const added=[],removed=[];let active=false,before=0,after=0;
  for(const line of patch.split('\n')){
    const h=/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
    if(h){active=true;before=Number(h[1]);after=Number(h[2]);continue;}
    if(line.startsWith('diff --git ')){active=false;continue;}
    if(!active)continue;
    if(line.startsWith('+'))added.push({line:after++,text:line.slice(1)});
    else if(line.startsWith('-'))removed.push({line:before++,text:line.slice(1)});
    else if(line.startsWith(' ')){before++;after++;}
  }
  return {added,removed};
}
