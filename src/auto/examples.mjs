import {lstatSync,readFileSync} from 'node:fs';
import {hash} from '../git.mjs';
import {inside} from '../trust-path.mjs';

const scalar=v=>v===null||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v)&&!Object.is(v,-0)||
  typeof v==='string'&&v.length<=100&&!/[\x00-\x1f\u2028\u2029]/.test(v);
const value=v=>scalar(v)||Array.isArray(v)&&v.length<=12&&v.every(scalar);

// An optional independent oracle. Never fill a gap in a supplied requirement
// by observing the current implementation.
export function examples(root,file,plan){
  const stat=lstatSync(file);
  if(!stat.isFile()||stat.size>32768||inside(root,file))throw Error('Expected a small external examples file');
  const bytes=readFileSync(file);
  let doc;
  try{doc=JSON.parse(bytes);}catch{throw Error('Invalid examples JSON');}
  if(doc?.schemaVersion!==1||doc.head!==plan.head||!Array.isArray(doc.examples)||
    !doc.examples.length||doc.examples.length>30)throw Error('Invalid or stale examples for this revision');
  const byPath=new Map();
  for(const e of doc.examples){
    if(!e||!plan.tree.has(e.path)||typeof e.export!=='string'||!/^[$a-zA-Z_][\w$]{0,99}$/.test(e.export)||
      e.property!==undefined&&(typeof e.property!=='string'||!/^[_a-zA-Z][\w]{0,39}$/.test(e.property))||
      !Array.isArray(e.args)||e.args.length>4||!e.args.every(value)||!value(e.expected)||
      Object.keys(e).some(k=>!['path','export','property','args','expected'].includes(k)))throw Error('Invalid external example');
    const list=byPath.get(e.path)??[];
    if(list.length>=3)throw Error('At most three examples per file');
    list.push({name:e.export,property:e.property,args:e.args,value:e.expected,basis:'external-example'});
    byPath.set(e.path,list);
  }
  return {byPath,sha256:hash(bytes)};
}
