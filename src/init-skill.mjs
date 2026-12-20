import {lstatSync,mkdirSync,readFileSync,unlinkSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {homedir} from 'node:os';

const digest=data=>createHash('sha256').update(data).digest('hex');
const stat=path=>lstatSync(path,{throwIfNoEntry:false});

export function manageSkill({remove=false,dryRun=false,target}={}){
  const root=process.cwd();
  const home=stat(homedir()), current=stat(root);
  if(home && home.dev===current.dev && home.ino===current.ino)throw Error('Run --skill in a project outside the home directory root');
  if(target!==undefined && !['claude','codex','all'].includes(target))throw Error('Expected --target claude|codex|all');
  const roots=['.claude','.agents'].filter((dir,i)=>target===undefined?stat(dir):target==='all'||target===['claude','codex'][i]);
  if(!roots.length)throw Error('No project agent directory detected. Specify --target claude|codex|all');
  const template=readFileSync(new URL('../integrations/skills/lumi-guardrail/SKILL.md',import.meta.url));
  // Preflight every destination before changing either installation.
  const plans=roots.map(dir=>{
    const dirs=[dir,join(dir,'skills'),join(dir,'skills','lumi-guardrail')];
    for(const parent of dirs){
      const info=stat(parent);
      if(info && !info.isDirectory())throw Error('Unsafe skill directory: '+parent);
    }
    const path=join(dirs.at(-1),'SKILL.md'), info=stat(path);
    if(info && (!info.isFile() || info.size!==template.length || digest(readFileSync(path))!==digest(template)))
      throw Error('Refusing to change modified or unmanaged skill: '+path);
    return {dirs,path,change:Boolean(info)===remove};
  });
  return plans.map(({dirs,path,change})=>{
    if(change && !dryRun){
      if(remove)unlinkSync(path);
      else{
        for(const dir of dirs)if(!stat(dir))mkdirSync(dir);
        writeFileSync(path,template,{flag:'wx'});
      }
    }
    const state=!change?'unchanged':remove?(dryRun?'would remove':'removed'):(dryRun?'would install':'installed');
    return {path,state};
  });
}
