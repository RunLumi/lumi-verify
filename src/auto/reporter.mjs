// Node test-runner event stream. Ignore console output and redact failure payloads.
import {relative} from 'node:path';
export default async function* reporter(events){
  for await(const {type,data:d} of events){
    if(!['test:pass','test:fail'].includes(type))continue;
    const file=d.file&&relative(process.cwd(),d.file).replaceAll('\\','/');
    const cause=d.details?.error?.cause;
    if(d.details?.type==='suite'&&(!d.details.error||d.details.error.failureType==='subtestsFailed')&&!d.skip&&!d.todo)continue;
    const status=d.skip||d.todo?'skip':type==='test:pass'?'pass':
      cause?.code==='ERR_ASSERTION'?'assertion':'error';
    yield JSON.stringify([file,d.name,status,d.line,d.column])+'\n';
  }
}
