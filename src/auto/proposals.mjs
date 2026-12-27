import {posix} from 'node:path';
import {maskJavaScriptNonCode} from '../js-literals.mjs';

export function inputsFor(source,site){
  const code=maskJavaScriptNonCode(source),line=code.split('\n')[site.line-1];
  const values=new Set([0,1,-1,2,0.5,10,100]);
  for(const m of (line+'\n'+code).matchAll(/(?:Math\.sqrt\()?(-?\b\d+(?:\.\d+)?(?:e[+-]?\d+)?)\b/gi)){
    if(values.size>=28)break;
    const n=m[0].startsWith('Math.sqrt(')?Math.sqrt(+m[1]):Number(m[1]);
    if(Number.isFinite(n)&&Math.abs(n)<=10000)for(const k of [n,n-1,n+1])values.add(k);
  }
  const args=[];
  for(const n of values)args.push([n],[n,n],[n,0],[0,n],[n,1],[1,n],[0,n,1],[n,n,1],[0,1,n],[n,n,n,1],[0,n,1,1]);
  for(const x of ['', 'a','Z','0','fooBar','foo-bar','foo bar','HTTPServer','ABc','Aa','ABCd','aBCd','X1y',' a ','a_b','é','用户Id','🐈','a.b','12.30','-1','1e3'])
    args.push([x],[x,x],[x,'']);
  for(const x of [[],[0],[1,2],[2,1],[0,0,1],[-1,0,1],[null,0,1],['a','B']])args.push([x],[x,0],[x,1]);
  args.push([true],[false],[null],[null,null],[null,0],[0,null],[false,true],[true,false]);
  return args;
}

function mapRows(result,inputs){
  if(!Array.isArray(result.observations))return null;
  const map=new Map();
  for(const {name,index,value,property,nonfinite} of result.observations){
    if(typeof name!=='string'||!/^[\w$]{1,100}$/.test(name)||!Number.isInteger(index)||!inputs[index])return null;
    if(property!==undefined&&(typeof property!=='string'||!/^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(property)))return null;
    const key=name+':'+index+(property?':'+property:''),encoded=JSON.stringify(value);
    if(map.has(key))return null;
    if(nonfinite===true&&property){map.set(key,null);continue;}
    if(!encoded||encoded.length>512||[value].flat().some(v=>v!==null&&typeof v==='object'))return null;
    map.set(key,encoded);
  }
  return map;
}

// A few floating-point rounding units are a poor regression expectation.
function close(a,b){
  if(typeof a==='number'&&typeof b==='number')
    return Math.abs(a-b)<=8*Number.EPSILON*Math.max(1,Math.abs(a),Math.abs(b));
  if(Array.isArray(a)&&Array.isArray(b))return a.length===b.length&&a.every((x,i)=>close(x,b[i]));
  return a===b;
}

// Require agreement with the prior revision whenever the module existed there.
// Otherwise characterize a new API and make that weaker basis explicit.
export async function witness(run,tree,prior,site){
  const inputs=inputsFor(tree.get(site.path).data.toString(),site);
  const query={path:site.path,inputs};
  const control=mapRows(await run(tree,{query}),inputs);
  if(!control?.size)return {reason:'no-supported-observations'};
  const mutant=mapRows(await run(tree,{query,site}),inputs);
  if(!mutant)return {reason:'probe-incomplete'};
  const historical=prior?.has(site.path);
  const reference=historical?mapRows(await run(prior,{query}),inputs):control;
  if(!reference)return {reason:'reference-incomplete'};
  const choices=[];
  let reason='no-distinguishing-input';
  for(const [key,value] of control){
    if(value===null||!mutant.has(key)||mutant.get(key)===value)continue;
    if(mutant.get(key)!==null&&close(JSON.parse(value),JSON.parse(mutant.get(key)))){
      if(reason==='no-distinguishing-input')reason='roundoff-only';
      continue;
    }
    if(reference.get(key)!==value){reason='reference-disagrees';continue;}
    const [name,i,property]=key.split(':');
    if(property&&mutant.get(key)===null&&inputs[+i].length<3)continue;
    choices.push({name,property,args:inputs[+i],value:JSON.parse(value),site,
      basis:historical?'prior-agreement':'new-module-characterization'});
  }
  // Prefer small reproducible witnesses. The native suite must still confirm them.
  if(!choices.length)return {reason};
  const cost=w=>JSON.stringify(w.args).length+Number(w.name==='default')+Number(Array.isArray(w.value));
  const ranked=choices.sort((a,b)=>cost(a)-cost(b)).slice(0,3);
  if(!historical)return ranked;
  // Recheck each selected observation without the preceding probe sequence.
  const stable=[];
  for(const choice of ranked){
    const result=await run(prior,{query:{path:site.path,only:choice.name,inputs:[choice.args]}});
    if(mapRows(result,[choice.args])?.get(choice.name+':0'+(choice.property?':'+choice.property:''))===JSON.stringify(choice.value))stable.push(choice);
  }
  return stable.length?stable:{reason:'reference-not-reproducible'};
}

function literal(x){
  if(typeof x==='number'&&x>0&&!Number.isInteger(x)){
    const n=Math.round(x*x);
    if(n<=10000&&Math.sqrt(n)===x)return 'Math.sqrt('+n+')';
  }
  return JSON.stringify(x);
}

export const title=w=>'Lumi '+w.site.id+' '+w.name+' boundary at '+w.site.path+':'+w.site.line;
export function render(runner,proposals){
  const lines=['// Generated characterization tests. Review the expected behavior before adopting.',
    "import assert from 'node:assert/strict';",
    runner.name==='node'?"import {test} from 'node:test';":"import {test} from 'vitest';"];
  const paths=[...new Set(proposals.map(w=>w.site.path))];
  for(const [i,path] of paths.entries()){
    const rel=posix.relative(posix.dirname(runner.proposal),path);
    lines.push('import * as api'+i+' from '+JSON.stringify(rel.startsWith('../')?rel:'./'+rel)+';');
  }
  // A throw from project code, including an AssertionError, cannot stand in
  // for the generated comparison. Escalate it as an inconclusive runner error.
  const typed=/\.[cm]?ts$/.test(runner.proposal);
  lines.push('', 'function observe(read'+(typed?': () => unknown':'')+') {',
    '  try {', '    const value = read();',
    '    if (value instanceof Promise) throw new Error();',
    '    return value;', '  } catch {',
    '    throw new Error("Expected a synchronous return value");', '  }', '}');
  for(const w of proposals){
    const member=/^[a-zA-Z_$][\w$]*$/.test(w.name)?'.'+w.name:'['+JSON.stringify(w.name)+']';
    const call='api'+paths.indexOf(w.site.path)+member+'('+w.args.map(literal).join(', ')+')'+(w.property?'.'+w.property:'');
    lines.push('','// '+w.basis,'test('+JSON.stringify(title(w))+', () => {',
      '  const actual = observe(() => '+call+');',
      '  assert.deepStrictEqual(actual, '+JSON.stringify(w.value)+');','});');
  }
  return lines.join('\n')+'\n';
}
