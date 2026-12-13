import {existsSync,mkdirSync,writeFileSync,readFileSync,unlinkSync,lstatSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {git,rootOf} from './git.mjs';
import {verify,format} from './verify.mjs';
const scripts={
 'pre-commit':'#!/bin/sh\n# lumi-verify managed v1\nexec lumi-verify check --mode staged --advisory\n',
 'pre-push':'#!/bin/sh\n# lumi-verify managed v1\nexec lumi-verify push-hook\n'
};
export function manageGitHooks(cwd,remove=false){
  const root=rootOf(cwd);let configured='';
  try{configured=git(root,['config','--get','core.hooksPath']).trim();}catch(e){if(e.status!==1)throw e;}
  if(configured)throw Error('Custom core.hooksPath detected; integrate manually.');
  const paths=Object.entries(scripts).map(([name,body])=>[resolve(root,git(root,['rev-parse','--git-path','hooks/'+name]).trim()),body]);
  for(const [path,body] of paths){
    let stat;try{stat=lstatSync(path);}catch(e){if(e.code!=='ENOENT')throw e;}
    if(stat&&(!stat.isFile()||readFileSync(path,'utf8')!==body))throw Error('Existing hook not managed by Lumi: '+path);
  }
  for(const [path,body] of paths){
    if(remove){if(existsSync(path))unlinkSync(path);}
    else if(!existsSync(path)){mkdirSync(dirname(path),{recursive:true});writeFileSync(path,body,{mode:0o755,flag:'wx'});}
  }
  return remove?'Lumi hooks removed.':'Lumi advisory Git hooks installed.';
}
export function pushHook(input,cwd=process.cwd(),emit=console.error){
  for(const line of input.split(/\r?\n/).filter(Boolean)){
    const parts=line.split(/\s+/);
    if(parts.length!==4){emit('Lumi: invalid pre-push input; not verified');continue;}
    const [,local,,remote]=parts;
    if(/^0+$/.test(local))continue;
    if(!/^[0-9a-f]{40}(?:[0-9a-f]{24})?$/.test(local)||!/^[0-9a-f]{40}(?:[0-9a-f]{24})?$/.test(remote)){emit('Lumi: unsupported ref; not verified');continue;}
    if(/^0+$/.test(remote)){emit('Lumi: new remote ref, no comparison base; not verified');continue;}
    try{emit(format(verify({cwd,mode:'range',base:remote,head:local})));}catch{emit('Lumi: pushed revision unavailable or inspection failed; not verified');}
  }
}
