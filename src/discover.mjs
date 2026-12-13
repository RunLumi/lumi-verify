import {lstatSync,readFileSync} from 'node:fs';
import {dirname,join,posix} from 'node:path';
import {git,rootOf,commit} from './git.mjs';
import {VERSION} from './verify.mjs';

const marker=/^(?:package\.json|go\.mod|Cargo\.toml|pyproject\.toml|pytest\.ini|Package\.swift|pom\.xml|build\.gradle(?:\.kts)?)$/;
const commands={
  'node':{argv:['npm','test'],note:'Runs the project test script and its lifecycle scripts; review them first.'},
  'go':{argv:['go','test','./...'],note:'May compile and execute project code and access dependencies.'},
  'rust':{argv:['cargo','test','--locked'],note:'Requires a lockfile and may run build scripts.'},
  'python':{argv:['python','-m','pytest'],note:'Requires pytest in the selected environment.'},
  'swift':{argv:['swift','test'],note:'May resolve dependencies and run build plugins.'},
  'maven':{argv:['mvn','test'],note:'May resolve plugins/dependencies and run project code.'},
  'gradle':{argv:['gradle','test'],note:'Review build scripts; use your trusted installed Gradle.'}
};
function parsePackage(root,sha,path){
  const spec=sha+':'+path;
  const size=Number(git(root,['cat-file','-s',spec]).trim());
  if(!Number.isSafeInteger(size)||size<1||size>1000000)return {state:'unknown',reason:'Manifest exceeds supported size.'};
  try{
    const p=JSON.parse(git(root,['cat-file','blob',spec]));
    if(!p||typeof p!=='object'||Array.isArray(p))throw Error('invalid');
    if(typeof p.scripts?.test!=='string'||!p.scripts.test.trim())return {state:'unknown',reason:'No explicit test script in committed manifest.'};
    if(/no test specified/i.test(p.scripts.test))return {state:'unknown',reason:'Manifest appears to contain a placeholder test script.'};
    return {state:'candidate',scriptPresent:true,workspace:!!p.workspaces};
  }catch{return {state:'unknown',reason:'Invalid committed package manifest.'};}
}
export function discover({cwd=process.cwd(),head='HEAD'}={}){
  const root=rootOf(cwd),sha=commit(root,head);
  const names=git(root,['ls-tree','-r','--name-only','-z',sha]).split('\0').filter(Boolean);
  const manifests=names.filter(p=>marker.test(posix.basename(p))).slice(0,500);
  const projects=[];
  for(const path of manifests){
    const name=posix.basename(path),directory=posix.dirname(path);
    const kind=name==='package.json'?'node':name==='go.mod'?'go':name==='Cargo.toml'?'rust':name==='pyproject.toml'||name==='pytest.ini'?'python':name==='Package.swift'?'swift':name==='pom.xml'?'maven':'gradle';
    const details=kind==='node'?parsePackage(root,sha,path):{state:'candidate'};
    projects.push({directory,manifest:path,kind,...details,
      suggestion:details.state==='candidate'?commands[kind]:null});
  }
  projects.sort((a,b)=>a.directory<b.directory?-1:a.directory>b.directory?1:a.kind.localeCompare(b.kind)||a.manifest.localeCompare(b.manifest));
  const limitations=['Committed manifest discovery only. Commands are suggestions, not proof that a runner is installed or tests exist. Nested projects can overlap. No project code executed.'];
  if(names.filter(p=>marker.test(posix.basename(p))).length>500)limitations.push('Manifest scan truncated at 500 entries.');
  return {schemaVersion:1,toolVersion:VERSION,kind:'project-discovery',verdict:'inconclusive',
    scope:'Read-only project discovery; no tests executed.',input:{head:sha},projects,limitations};
}
export function formatDiscovery(r){
  const out=['Lumi Verify | PROJECT CHECKS',r.projects.length+' committed project manifests'];
  for(const p of r.projects.slice(0,20)){
    out.push('['+p.state+'] '+p.kind+' '+JSON.stringify(p.directory));
    if(p.suggestion)out.push('  Suggested: '+p.suggestion.argv.join(' '),'  '+p.suggestion.note);
    else out.push('  '+p.reason);
  }
  if(r.projects.length>20)out.push('… more projects in --json.');
  out.push('Use test-run --trust-project for supported automatic execution, or gate for independently reviewed policies.');
  return out.concat(r.limitations,r.scope).join('\n')+'\n';
}
