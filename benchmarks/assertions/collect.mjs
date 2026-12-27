// Only Git objects. No checkout, installation, project hooks or model calls.
import {git,snapshot,filePatch,hash} from '../../src/git.mjs';
import {inspect} from '../../src/integrity.mjs';
import {writeFileSync} from 'node:fs';
const projects=[
  ['honojs/hono','e5918fd32b515eae9fdc6660b2213e301ff51aaf','calibration'],
  ['fastify/fastify','683453c4734ec0e15e11de66d1ce659a232a9776','evaluation']
];
const test=path=>/\.[cm]?[jt]sx?$/i.test(path)&&/(?:^|\/)(?:tests?|__tests__|specs?|integration-tests?)\/|[._-](?:test|spec)\./i.test(path);
const rows=[],inputs=[];
for(const [i,[repo,tip,split]] of projects.entries()){
  const cwd=process.argv[2+i];
  if(!cwd)throw Error('Expected local Hono and Fastify repository paths');
  const seen=new Set();
  for(const line of git(cwd,['log','--first-parent','-500','--format=%H %P %s',tip]).split('\n')){
    const match=/^([a-f0-9]{40}) ([a-f0-9]{40}) (?:.*\(#[0-9]+\)$|.*Merge pull request #\d+ from )/.exec(line);
    if(!match)continue;
    const [,head,base]=match;
    const pr=Number((/\(#(\d+)\)$/.exec(line)??/Merge pull request #(\d+)/.exec(line))[1]);
    if(seen.has(pr))continue;
    const snap=snapshot(cwd,{mode:'range',base,head});
    const paths=snap.changes.map(c=>c.path).filter(test);
    if(!paths.length)continue;
    seen.add(pr);
    const id=repo+'#'+pr;
    // Git lengthens abbreviated blob IDs when more objects enter the repository.
    const patch=paths.map(p=>filePatch(cwd,snap,p)
      .replace(/^index ([0-9a-f]{7})[0-9a-f]*\.\.([0-9a-f]{7})[0-9a-f]*/gm,'index $1..$2')).join('\n');
    const digest=hash(JSON.stringify([id,base,head,patch]));
    const {findings,limitations}=inspect(cwd,snap);
    const rules=[...new Set(findings.filter(f=>paths.includes(f.path)&&
      ['TAUTOLOGICAL_ASSERTION','ASSERTION_COUNT_DECREASED'].includes(f.code)).map(f=>f.code))];
    rows.push({id,base,head,split,digest,rules,incomplete:limitations.length>0});
    inputs.push({id,digest,patch});
    if(seen.size===100)break;
  }
  if(seen.size!==100)throw Error('Insufficient first-parent history for '+repo+': '+seen.size);
}
if(process.argv[4])writeFileSync(process.argv[4],JSON.stringify(inputs),{flag:'wx',mode:0o600});
console.log(rows.map(r=>JSON.stringify(r)).join('\n'));
