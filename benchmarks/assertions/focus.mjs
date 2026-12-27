// Secondary diagnostic. Count candidate replacements without sending or printing source.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {hash} from '../../src/git.mjs';

const pattern=/\b(?:expect\s*\(|assert(?:\.\w+)?\s*\(|t\.(?:equal|same|strictSame|ok|notOk|match|throws|rejects|deepEqual)\s*\()/;
export function replacements(patch){
  // Only adjacent removal/addition pairs in a single zero-context hunk.
  // Multiple replacements or multiline assertions need manual alignment.
  const pairs=[];
  for(const h of patch.split(/^@@ -\d+(?:,\d+)? \+\d+(?:,\d+)? @@[^\n]*\n/m).slice(1)){
    const lines=h.split(/^diff --git /m)[0].trimEnd().split('\n');
    if(lines.length!==2||!lines[0].startsWith('-')||!lines[1].startsWith('+'))continue;
    if(lines.every(line=>pattern.test(line))&&lines[0].slice(1).trim()!==lines[1].slice(1).trim())
      pairs.push(lines.join('\n'));
  }
  return pairs;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const rows=readFileSync(new URL('sample.jsonl',import.meta.url),'utf8').trim().split('\n').map(s=>JSON.parse(s));
  const data=JSON.parse(readFileSync(process.argv[2],'utf8'));
  if(rows.length!==data.length)throw Error('Incomplete input');
  for(const [i,r] of rows.entries()){
    const {id,patch}=data[i];
    if(r.id!==id||hash(JSON.stringify([id,r.base,r.head,patch]))!==r.digest)throw Error('Wrong patch');
    const pairs=replacements(patch);
    if(pairs.length)console.log(JSON.stringify({id,digest:r.digest,pairs:pairs.map(hash)}));
  }
}
