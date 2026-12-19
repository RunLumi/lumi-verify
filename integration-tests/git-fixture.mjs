import {execFileSync} from 'node:child_process';

const inheritedGitEnvironment=/^GIT_(?:DIR|WORK_TREE|INDEX_FILE|COMMON_DIR|PREFIX|OBJECT_DIRECTORY|ALTERNATE_OBJECT_DIRECTORIES|CONFIG_COUNT|CONFIG_KEY_\d+|CONFIG_VALUE_\d+)$/;

export function git(cwd,...args){
  const env={...process.env};
  for(const name of Object.keys(env))if(inheritedGitEnvironment.test(name))delete env[name];
  return execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe'],env});
}

export const gitText=(cwd,...args)=>git(cwd,...args).trim();
