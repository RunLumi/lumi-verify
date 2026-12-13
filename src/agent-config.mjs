import {lstatSync,readFileSync,writeFileSync,mkdirSync,renameSync,unlinkSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {randomUUID} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {rootOf} from './git.mjs';

const files={claude:'.claude/settings.json',codex:'.codex/hooks.json'};
const record=x=>x&&typeof x==='object'&&!Array.isArray(x);
const managed=repair=>({hooks:[{type:'command',command:'lumi-verify agent-stop'+(repair?' --repair':''),timeout:30}]});
const groupOwned=x=>[false,true].some(repair=>isDeepStrictEqual(x,managed(repair)));
const isLumi=h=>record(h)&&typeof h.command==='string'&&/^lumi-verify agent-stop(?:\s|$)/.test(h.command);
const stat=p=>{try{return lstatSync(p);}catch(e){if(e.code==='ENOENT')return null;throw e;}};
export function manageAgentConfig({cwd=process.cwd(),agent,remove=false,repair=false,dryRun=false}={}){
  if(!Object.hasOwn(files,agent))throw Error('Select claude or codex');
  if(remove&&repair)throw Error('Remove does not accept --repair');
  const root=rootOf(cwd),path=join(root,files[agent]),dir=dirname(path),d=stat(dir),s=stat(path);
  if(d&&!d.isDirectory())throw Error('Agent configuration directory is not an ordinary directory');
  if(s&&(!s.isFile()||s.size>1000000))throw Error('Refuse symlink, special or oversized configuration');
  if(remove&&!s)return {agent,path:files[agent],state:'absent'};
  const original=s?readFileSync(path):null;
  let settings;
  try{settings=original?JSON.parse(original):{};}catch{throw Error('Invalid existing JSON; no changes made');}
  if(!record(settings))throw Error('Invalid settings object');
  if(agent==='claude'&&settings.disableAllHooks===true&&!remove)throw Error('Hooks disabled by project settings; change explicitly yourself');
  if(settings.hooks!==undefined&&!record(settings.hooks))throw Error('Existing hooks object invalid');
  const hooks=settings.hooks??{},existing=hooks.Stop??[];
  if(!Array.isArray(existing)||existing.some(g=>!record(g)||!Array.isArray(g.hooks)))throw Error('Existing Stop hooks are unsupported; merge manually');
  const owned=existing.filter(groupOwned);
  if(existing.some(g=>!groupOwned(g)&&g.hooks.some(isLumi)))throw Error('Customized Lumi hook detected; edit manually');
  const target=managed(repair);
  if(remove&&!owned.length)return {agent,path:files[agent],state:'absent'};
  if(!remove&&owned.length===1&&isDeepStrictEqual(owned[0],target))return {agent,path:files[agent],state:'unchanged'};
  const next=existing.filter(g=>!groupOwned(g));
  if(!remove)next.push(target);
  if(next.length)hooks.Stop=next;else delete hooks.Stop;
  if(Object.keys(hooks).length)settings.hooks=hooks;else delete settings.hooks;
  const state=remove?'removed':'installed';
  if(dryRun)return {agent,path:files[agent],state:remove?'would-remove':'would-install'};
  const body=JSON.stringify(settings,null,2)+'\n';
  if(!d)mkdirSync(dir,{recursive:false,mode:0o700});
  // Atomic replacement of existing file; refuse concurrent detected edits.
  // Never changes trust settings or permissions entries, and no files staged.
  if(!s){writeFileSync(path,body,{flag:'wx',mode:0o600});}
  else{
    const tmp=join(dir,'.lumi-verify-'+randomUUID()+'.tmp');
    try{
      writeFileSync(tmp,body,{flag:'wx',mode:s.mode&0o777});
      const current=stat(path);
      if(!current?.isFile()||!readFileSync(path).equals(original))throw Error('Configuration changed concurrently; retry after reviewing it');
      renameSync(tmp,path);
    }finally{try{unlinkSync(tmp);}catch(e){if(e.code!=='ENOENT')throw e;}}
  }
  return {agent,path:files[agent],state};
}
