#!/usr/bin/env node
import {readFileSync} from 'node:fs';
import {verify,statusCode,format,VERSION} from '../src/verify.mjs';
import {manageGitHooks,pushHook} from '../src/hooks.mjs';
const help='Lumi Verify '+VERSION+'\n\n  lumi-verify check [--mode working|staged|range] [--base REF] [--head REF]\n                    [--policy PATH] [--json] [--advisory]\n  lumi-verify init --git | uninstall --git\n\nDefault: no network, LLM or repository command execution.\nExit 0 checks passed (or advisory), 1 failed check, 2 inconclusive/review, 3 error.';
function main(args){
  const [command='help',...rest]=args;
  if(['help','--help','-h'].includes(command)){console.log(help);return 0;}
  if(command==='--version'){console.log(VERSION);return 0;}
  if(command==='init'||command==='uninstall'){
    if(rest.length!==1||rest[0]!=='--git')throw Error('Explicit --git required');
    console.log(manageGitHooks(process.cwd(),command==='uninstall'));return 0;
  }
  if(command==='push-hook'){if(rest.length)throw Error('Unexpected arguments');pushHook(readFileSync(0,'utf8'));return 0;}
  if(command!=='check')throw Error('Unknown command: '+command);
  const options={},flags={},map={'--mode':'mode','--base':'base','--head':'head','--policy':'policyPath'};
  for(let i=0;i<rest.length;i++){
    const a=rest[i];
    if(a==='--json'||a==='--advisory'){if(flags[a])throw Error('Duplicate flag '+a);flags[a]=true;}
    else if(Object.hasOwn(map,a)){
      if(Object.hasOwn(options,map[a])||i+1===rest.length||rest[i+1].startsWith('--'))throw Error('Missing or duplicate option '+a);
      options[map[a]]=rest[++i];
    }else throw Error('Unknown option '+a);
  }
  const r=verify(options);
  process.stdout.write(flags['--json']?JSON.stringify(r,null,2)+'\n':format(r));
  return statusCode(r,{advisory:!!flags['--advisory']});
}
try{process.exitCode=main(process.argv.slice(2));}catch(e){console.error('Lumi Verify error: '+JSON.stringify(e.message));process.exitCode=3;}
