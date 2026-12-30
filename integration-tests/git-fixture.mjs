import {execFileSync} from 'node:child_process';

const inheritedGitEnvironment=/^GIT_(?:DIR|WORK_TREE|INDEX_FILE|COMMON_DIR|PREFIX|OBJECT_DIRECTORY|ALTERNATE_OBJECT_DIRECTORIES|CONFIG_COUNT|CONFIG_KEY_\d+|CONFIG_VALUE_\d+)$/;

export function git(cwd,...args){
  const env={...process.env};
  for(const name of Object.keys(env))if(inheritedGitEnvironment.test(name))delete env[name];
  env.GIT_CONFIG_NOSYSTEM='1';
  env.GIT_CONFIG_GLOBAL=process.platform==='win32'?'NUL':'/dev/null';
  env.GIT_NO_REPLACE_OBJECTS='1';
  env.GIT_TERMINAL_PROMPT='0';
  return execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe'],env});
}

export const gitText=(cwd,...args)=>git(cwd,...args).trim();
