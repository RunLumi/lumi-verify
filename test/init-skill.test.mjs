import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,rmSync,existsSync,readFileSync,writeFileSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const cli=fileURLToPath(new URL('../bin/lumi-verify.mjs',import.meta.url));
const template=readFileSync(new URL('../integrations/skills/lumi-guardrail/SKILL.md',import.meta.url));
function fixture(t){
  const cwd=mkdtempSync(join(tmpdir(),'lumi-skill-'));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  function run(status,command,...flags){
    const r=spawnSync(process.execPath,[cli,command,'--skill',...flags],{cwd,encoding:'utf8'});
    assert.equal(r.status,status,r.stderr);
    return r.stdout+r.stderr;
  }
  const path=dir=>join(cwd,dir,'skills','lumi-guardrail','SKILL.md');
  return {cwd,run,a:path('.claude'),b:path('.agents')};
}

test('preview and round trip both project skills',t=>{
  const {cwd,run,a,b}=fixture(t);
  assert.match(run(0,'init','--target','all','--dry-run'),/lumi-guardrail[\\/]SKILL.md/);
  for(const dir of ['.claude','.agents'])assert.ok(!existsSync(join(cwd,dir)));
  run(0,'init','--target','all');
  run(0,'init');
  run(0,'uninstall','--dry-run');
  for(const path of [a,b])assert.deepEqual(readFileSync(path),template);
  run(0,'uninstall');
  for(const path of [a,b])assert.ok(!existsSync(path));
});

test('detect only existing directories and protect edited files across targets',t=>{
  const {cwd,run,a,b}=fixture(t);
  run(3,'init');
  run(3,'init','--target','unknown');
  mkdirSync(join(cwd,'.agents'));
  run(0,'init');
  assert.ok(!existsSync(a));
  writeFileSync(b,Buffer.alloc(template.length));
  assert.match(run(3,'init','--target','all'),/unmanaged/);
  assert.ok(!existsSync(a));
  run(0,'init','--target','claude');
  run(3,'uninstall');
  assert.deepEqual(readFileSync(a),template);
  assert.deepEqual(readFileSync(b),Buffer.alloc(template.length));
});

test('refuse linked agent directories',t=>{
  const {cwd,run}=fixture(t);
  symlinkSync(cwd,join(cwd,'.agents'),'junction');
  assert.match(run(3,'init','--target','codex'),/Unsafe/);
  assert.ok(!existsSync(join(cwd,'skills')));
});
