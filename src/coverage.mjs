import {readFileSync,lstatSync,realpathSync} from 'node:fs';
import {posix,win32,relative,isAbsolute,sep} from 'node:path';
import {hash,rootOf,snapshot,filePatch,hunkLines} from './git.mjs';
import {classifyPath} from './plan.mjs';
import {VERSION} from './verify.mjs';

const limit=32*1024*1024;
const positive=x=>/^[1-9][0-9]*$/.test(x)&&Number.isSafeInteger(Number(x));
const count=x=>/^[0-9]+$/.test(x)&&Number.isSafeInteger(Number(x));
// LCOV sources are normally absolute paths on the producing host or
// repository-relative. Do not match by basename: monorepos have collisions.
export function sourcePath(root,raw){
  if(!raw||raw.includes('\0')||raw.split(/[\\/]/).includes('..'))return null;
  let p=raw;
  if(isAbsolute(p)){
    // Git, Node and the coverage runner can spell the same path differently,
    // notably macOS /var vs /private/var and Windows short path aliases.
    // Require existing same-host absolute sources; never guess by basename.
    try{p=relative(realpathSync.native(root),realpathSync.native(p)).split(sep).join('/');}
    catch{return null;}
  }else if(win32.isAbsolute(p)||posix.isAbsolute(p)){
    return null; // report produced on another host: use relative SF entries
  }else p=p.replaceAll('\\','/');
  if(p.startsWith('/')||p.includes(':'))return null;
  // Reject traversal, not just normalized escape.
  if(p.split('/').includes('..'))return null;
  p=posix.normalize(p);
  return p==='.'||p==='..'||p.startsWith('../')?null:p;
}
export function readLcov(root,path){
  const st=lstatSync(path);
  if(!st.isFile()||st.size>limit)throw Error('LCOV report must be a regular file <=32 MiB');
  const bytes=readFileSync(path);
  if(bytes.length>limit)throw Error('LCOV report too large');
  const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  const files=new Map();let current=null,seen=0,ignored=0,records=0;
  for(const line of text.split(/\r?\n/)){
    if(!line)continue;
    if(line.startsWith('SF:')){
      if(current)throw Error('Missing end_of_record before next LCOV source');
      current={path:sourcePath(root,line.slice(3)),lines:new Map()};continue;
    }
    if(line==='end_of_record'){
      if(!current)throw Error('LCOV record ended without a source');
      records++;
      if(!current.path)ignored++;
      else{
        const merged=files.get(current.path)||new Map();
        for(const [n,hit] of current.lines)merged.set(n,hit||merged.get(n)===true);
        files.set(current.path,merged);
      }
      current=null;continue;
    }
    if(line.startsWith('DA:')){
      if(!current)throw Error('LCOV line data outside source record');
      const [n,h,...extra]=line.slice(3).split(',');
      if(!positive(n)||!count(h)||extra.length>1)throw Error('Invalid LCOV line data');
      if(++seen>1000000)throw Error('LCOV line record limit exceeded');
      current.lines.set(Number(n),Number(h)>0||current.lines.get(Number(n))===true);
      continue;
    }
    // Other LCOV records (branch, function, totals and test name) are not
    // line evidence. Do not infer executed lines from summary totals.
    if(!/^[A-Z][A-Z0-9_]*:/.test(line))throw Error('Unsupported LCOV record');
  }
  if(current)throw Error('Unterminated LCOV record');
  if(!records)throw Error('No LCOV source records');
  return {files,digest:hash(bytes),records,ignored};
}
const sourceKinds=new Set(['source','security','financial','data','interface','concurrency']);
export function assessCoverage({cwd=process.cwd(),base,head='HEAD',reportPath}={}){
  if(!base||!reportPath)throw Error('coverage requires --base and --report');
  const root=rootOf(cwd),s=snapshot(root,{mode:'range',base,head}),lcov=readLcov(root,reportPath);
  const files=[],totals={changedLines:0,mappedLines:0,hitLines:0,missedLines:0,unmappedLines:0};
  for(const x of s.changes){
    if(x.status==='D'||!sourceKinds.has(classifyPath(x.path).kind))continue;
    const lines=[...new Set(hunkLines(filePatch(root,s,x.path)).added.map(l=>l.line))].sort((a,b)=>a-b);
    const map=lcov.files.get(x.path),hit=[],missed=[],unmapped=[];
    for(const n of lines){
      if(!map?.has(n))unmapped.push(n);
      else if(map.get(n))hit.push(n);else missed.push(n);
    }
    const counts={changedLines:lines.length,mappedLines:hit.length+missed.length,hitLines:hit.length,missedLines:missed.length,unmappedLines:unmapped.length};
    for(const k of Object.keys(totals))totals[k]+=counts[k];
    files.push({path:x.path,sourceRecord:!!map,...counts,hit:hit.slice(0,100),missed:missed.slice(0,100),unmapped:unmapped.slice(0,100),
      lineListsTruncated:hit.length>100||missed.length>100||unmapped.length>100});
  }
  const after=snapshot(root,{mode:'range',base:s.baseSha,head:s.headSha});
  const limitations=['Imported LCOV report is not independently executed, source-bound or authenticated. Report line numbers may be stale.',
    'Mapped-line percentage excludes unmapped changed lines; unmapped lines can be nonexecutable, missing instrumentation or missing files. Deleted lines and unclassified paths are excluded.'];
  if(lcov.ignored)limitations.push(lcov.ignored+' source records outside this checkout or unsupported path format were ignored.');
  if(after.digest!==s.digest)limitations.push('Inputs changed during inspection; rerun.');
  return {schemaVersion:1,toolVersion:VERSION,kind:'imported-line-coverage',verdict:'inconclusive',
    scope:'Advisory LCOV mapping, not a verified coverage gate.',
    input:{base:s.baseSha,head:s.headSha,sha256:s.digest,reportSha256:lcov.digest},
    totals,coverageOfMapped:totals.mappedLines?100*totals.hitLines/totals.mappedLines:null,
    mappingRate:totals.changedLines?100*totals.mappedLines/totals.changedLines:null,files,limitations};
}
export function formatCoverage(r){
  const pct=n=>n===null?'n/a':n.toFixed(1)+'%';
  const out=['Lumi Verify | CHANGED-LINE COVERAGE (IMPORTED)',
    'Covered '+r.totals.hitLines+'/'+r.totals.mappedLines+' mapped lines ('+pct(r.coverageOfMapped)+')',
    r.totals.unmappedLines+' unmapped changed lines | mapping '+pct(r.mappingRate)];
  for(const f of r.files.filter(x=>x.missedLines||x.unmappedLines).slice(0,12)){
    out.push(JSON.stringify(f.path)+' — '+f.missedLines+' reported misses, '+f.unmappedLines+' unmapped');
    if(f.missed.length)out.push('  Add tests for reported misses: '+f.missed.join(', ')+(f.lineListsTruncated?' …':''));
    if(f.unmapped.length)out.push('  Unmapped: '+f.unmapped.join(', ')+(f.lineListsTruncated?' …':''));
  }
  return out.concat(r.limitations.map(l=>'[unknown] '+l),r.scope).join('\n')+'\n';
}
