import {statSync,realpathSync} from 'node:fs';
import {relative,isAbsolute,sep,dirname} from 'node:path';

// Both paths must exist. Canonicalize and check actual filesystem ancestry,
// including aliases, rather than trusting a textual prefix.
export function inside(root,path){
  root=realpathSync.native(root);path=realpathSync.native(path);
  const r=relative(root,path);
  if(r===''||(!r.startsWith('..'+sep)&&r!=='..'&&!isAbsolute(r)))return true;
  const target=statSync(root,{bigint:true});
  for(let current=path;;){
    const s=statSync(current,{bigint:true});
    if(target.ino!==0n&&target.dev===s.dev&&target.ino===s.ino)return true;
    const parent=dirname(current);if(parent===current)break;current=parent;
  }
  return false;
}
