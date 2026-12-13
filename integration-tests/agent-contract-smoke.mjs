import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {lstatSync,readlinkSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
const cwd=fileURLToPath(new URL('..',import.meta.url));
const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']});
assert.match(git('ls-files','--stage','--','CLAUDE.md'),/^120000 [0-9a-f]+ 0\tCLAUDE\.md\r?\n$/);
assert.equal(git('cat-file','blob','HEAD:CLAUDE.md'),'AGENTS.md');
const alias=join(cwd,'CLAUDE.md'),canonical=join(cwd,'AGENTS.md');
assert.ok(lstatSync(canonical).isFile()&&!lstatSync(canonical).isSymbolicLink());
if(lstatSync(alias).isSymbolicLink()){
  assert.equal(readlinkSync(alias),'AGENTS.md');
  assert.deepEqual(readFileSync(alias),readFileSync(canonical));
}else{
  assert.equal(process.platform,'win32','Expected a real symlink on Unix CI');
  assert.equal(readFileSync(alias,'utf8'),'AGENTS.md');
  console.log('Windows checkout materialized the link target; read AGENTS.md directly or enable symlinks.');
}
console.log('Verified Git symlink CLAUDE.md -> AGENTS.md.');
