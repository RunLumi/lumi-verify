// Subprocess only. Never import project code in the verifier.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';

const {path,inputs,only}=JSON.parse(readFileSync(0,'utf8'));
const api=await import(pathToFileURL(resolve(path)).href);
const observations=[];
const scalar=x=>x===null||typeof x==='boolean'||(typeof x==='number'&&Number.isFinite(x)&&!Object.is(x,-0))||
  (typeof x==='string'&&x.length<=100&&!/[\x00-\x1f]/.test(x));
for(const name of Object.keys(api).filter(k=>/^[\w$]+$/.test(k)&&typeof api[k]==='function').slice(0,6)){
  if(only&&name!==only)continue;
  const fn=api[name];
  if(fn.constructor?.name!=='Function'||fn.length>4||/^class\b/.test(Function.prototype.toString.call(fn)))continue;
  for(const [index,args] of inputs.entries()){
    if(args.length<Math.min(fn.length,1)||args.length>Math.max(1,fn.length))continue;
    try{
      const value=Reflect.apply(fn,undefined,structuredClone(args));
      if(value instanceof Promise){value.catch(()=>{});continue;}
      if(scalar(value)||(Array.isArray(value)&&value.length<=12&&[...value].every(scalar)))
        observations.push({name,index,value});
      else if(value&&typeof value==='object'&&!Array.isArray(value)){
        // Observe only small own data fields. Never call getters or stringify
        // objects (custom toJSON, cycles, prototypes or arbitrary string fields).
        for(const property of Object.keys(value).slice(0,8)){
          if(!/^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(property))continue;
          const field=Object.getOwnPropertyDescriptor(value,property)?.value;
          if(typeof field!=='number'&&typeof field!=='boolean')continue;
          if(scalar(field))observations.push({name,index,property,value:field});
          else if(!Number.isFinite(field))observations.push({name,index,property,nonfinite:true});
        }
      }
    }catch{/* No assertions about exceptions or unsupported input shapes. */}
  }
}
process.stdout.write(JSON.stringify({observations}));
