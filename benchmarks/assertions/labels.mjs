// Keep model and rule outputs away from reviewers. Never run code from the patch.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const sample=readFileSync(new URL('sample.jsonl',import.meta.url),'utf8').trim().split('\n').map(s=>JSON.parse(s));
function read(path){
  const rows=readFileSync(path,'utf8').trim().split('\n').map(s=>JSON.parse(s));
  const ids=new Map(rows.map(r=>[r.id,r]));
  if(ids.size!==rows.length||ids.size!==sample.length)throw Error('One review per PR required');
  return sample.map(({id,digest})=>{
    const r=ids.get(id);
    if(r?.digest!==digest||!['yes','no','unsure'].includes(r.label)||
        typeof r.evidence!=='string'||!r.evidence.trim()||r.evidence.length>2000)
      throw Error('Missing judgment, rationale or digest match for '+id);
    return r.label;
  });
}
export function adjudicate(first,second){
  const a=read(first),b=read(second);
  return sample.map(({id,digest},i)=>({id,digest,label:a[i]===b[i]?a[i]:'unsure',disagreement:a[i]!==b[i]}));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const args=process.argv.slice(2);
  if(args.length!==0&&args.length!==2)throw Error('Supply zero or two independent review files');
  const rows=args.length?adjudicate(...args):sample.map(({id,base,head,digest})=>({
    id,digest,url:'https://github.com/'+id.replace('#','/pull/'),base,head,label:null,evidence:''
  }));
  console.log(rows.map(r=>JSON.stringify(r)).join('\n'));
}
