import {posix} from 'node:path';
import {git,rootOf,snapshot,changedFileText} from './git.mjs';
import {replayCandidate} from './behavior.mjs';
import {inspect} from './integrity.mjs';
import {isTestPath} from './languages.mjs';
import {VERSION} from './verify.mjs';

const tests={test:isTestPath};
const rules=[
  ['policy','high',/(?:^|\/)(?:\.github\/(?:workflows|actions)\/|\.claude\/|\.codex\/|\.opencode\/|\.githooks\/|\.husky\/|\.lumi(?:-verify)?(?:\/|\.|$))|(?:^|\/)(?:(?:AGENTS|CLAUDE)\.md|CODEOWNERS|lumi-verify\.[^/]+)$/i,'Review changes against the protected policy; confirm tests, thresholds and exclusions are not weakened.'],
  ['dependency','high',/(?:^|\/)(?:package-lock\.json|pnpm-lock\.yaml|yarn\.lock|Cargo\.(?:lock|toml)|go\.(?:mod|sum|work)|pyproject\.toml|requirements[^/]*\.txt|(?:poetry|uv|Pipfile)\.lock|Pipfile|Gemfile(?:\.lock)?|[^/]+\.gemspec|Package\.(?:swift|resolved)|(?:build|settings)\.gradle(?:\.kts)?|gradle\.lockfile|libs\.versions\.toml|pom\.xml|[^/]+\.csproj|packages\.lock\.json|Directory\.Packages\.props|composer\.(?:json|lock)|pubspec\.(?:yaml|lock)|mix\.(?:exs|lock)|build\.sbt|[^/]+\.rockspec|renv\.lock|DESCRIPTION|vcpkg\.json|conanfile\.(?:txt|py))$/i,'Check locked dependency installation, compatibility and existing tests in a disposable runner.'],
  ['test','standard',tests,'Review assertions against intended behavior and challenge them with mutation testing.'],
  ['localization','standard',/(?:^|\/)(?:locales?|translations?)\/[^/]+\.json$/i,'Check locale-key and placeholder parity, then review user-facing wording and examples in this locale; path heuristics cannot prove translation accuracy.'],
  ['documentation','low',/(?:^|\/)(?:README|CHANGELOG|CONTRIBUTING|LICENSE)(?:\.[^/]+)?$|\.(?:md|mdx|rst|txt|adoc)$/i,'Check examples, links and documented commands.'],
  ['security','high',/(?:^|[\/_.-])(?:auth|authentication|authorization|permissions?|security|crypto|tokens?|secrets?|oauth|sessions?|acl|rbac)(?:[\/_.-]|$)/i,'Exercise denied access, invalid credentials and privilege boundaries.'],
  ['financial','high',/(?:^|[\/_.-])(?:payments?|billing|ledger|wallet|transfers?|money|refunds?|balances?|checkout|pricing)(?:[\/_.-]|$)/i,'Exercise negative, zero, exact-boundary, insufficient-funds and overflow cases; specify conservation and idempotency invariants.'],
  ['data','high',/(?:^|[\/_.-])(?:migrations?|schemas?|database|sql|storage|persistence)(?:[\/_.-]|$)/i,'Exercise existing data, malformed input, migration and rollback with disposable data.'],
  ['interface','high',/(?:^|[\/_.-])(?:api|openapi|graphql|proto|contracts?|routes?)(?:[\/_.-]|$)/i,'Compare previous and new contracts; exercise malformed requests and error responses.'],
  ['concurrency','high',/(?:^|[\/_.-])(?:queues?|workers?|locks?|retry|cache|concurrency|schedulers?)(?:[\/_.-]|$)/i,'Exercise repeated delivery, timeout, cancellation and retries; run race tests where supported.'],
  ['source','standard',/\.(?:[cm]?[jt]sx?|pyi?|go|rs|java|kt|kts|swift|cs|cpp|cc|cxx|c|h|hh|hpp|hxx|rb|rake|php|scala|sc|sh|bash|bats|ps1|lua|dart|vue|svelte|sql|r|exs?)$/i,'Run affected tests and exercise changed branches and failure paths.']
];
export function classifyPath(path){
  const designTokenStylesheet=/(?:^|[\\/_-])tokens\.css$/i.test(path);
  const r=rules.find(x=>x[2].test(path)&&!(x[0]==='security'&&designTokenStylesheet));
  return r?{kind:r[0],priority:r[1],recommendation:r[3]}:{kind:'other',priority:'unknown',recommendation:'Review manually; no supported classification.'};
}
// Strip the test-name conventions of the listed languages so FooTest.java,
// foo_test.go, test_foo.py and test-foo.R all pair with foo.
const stem=p=>posix.basename(p).replace(/\.[^.]+$/,'').replace(/(?:[._-](?:tests?|spec|unittest))$/i,'').replace(/^test[_-]/i,'')
  .replace(/(?<=[a-z0-9])(?:Tests?|TestCase|Spec|Suite|IT)$/,'').toLowerCase();
const genericDirectories=new Set(['src','lib','app','apps','test','tests','spec','specs','integration-tests','components','modules','utils','shared','common','pages','routes','controllers','services','models']);
const moduleStem=p=>{
  const parts=posix.dirname(p).split('/').filter(Boolean);
  for(let i=parts.length-1;i>=0;i--){const value=parts[i].toLowerCase();if(!genericDirectories.has(value))return value;}
  return null;
};
const testCandidatesFor=(path,index)=>{
  const nameStem=stem(path),keys=[nameStem,nameStem.split('-',1)[0],moduleStem(path)].filter(Boolean);
  return [...new Set(keys.flatMap(key=>index.get(key)??[]))].slice(0,3);
};
const packageDependencyFields=['dependencies','devDependencies','optionalDependencies','peerDependencies','bundledDependencies','overrides','resolutions','engines','packageManager','workspaces'];
function changedPackageDependencies(cwd,snap,path,status){
  const beforeText=changedFileText(cwd,snap,path,status,'base'),afterText=changedFileText(cwd,snap,path,status,'head');
  if(beforeText===null||afterText===null)return true;
  try{
    const signature=text=>{
      const manifest=text===undefined?{}:JSON.parse(text);
      return JSON.stringify(packageDependencyFields.map(key=>{
        const value=manifest[key];
        return [key,value&&typeof value==='object'&&Object.keys(value).length===0?undefined:value];
      }));
    };
    return signature(beforeText)!==signature(afterText);
  }catch{return true;}
}
const rank={high:0,standard:1,unknown:2,low:3};
export function plan({cwd=process.cwd(),mode='working',base,head}={}){
  const root=rootOf(cwd),s=snapshot(root,{mode,base,head});
  const replayCandidates=[];
  const {findings,limitations}=inspect(root,s,(path,patch,read)=>{
    const candidate=replayCandidate(path,patch,read);
    if(candidate)replayCandidates.push(candidate);
  });
  const names=s.mode==='range'?git(root,['ls-tree','-r','--name-only','-z',s.headSha]):git(root,['ls-files','--cached','-z']);
  const removed=new Set(s.changes.filter(x=>x.status==='D').map(x=>x.path)),index=new Map();
  for(const p of [...new Set([...names.split('\0').filter(Boolean),...s.untracked])].sort()){
    if(removed.has(p)||!tests.test(p))continue;
    const k=stem(p);if(!index.has(k))index.set(k,[]);index.get(k).push(p);
  }
  const items=[...s.changes,...s.untracked.map(path=>({path,status:'?'}))].map(x=>{
    const packageManifestPath=/(?:^|\/)package\.json$/i.test(x.path);
    const c=packageManifestPath&&changedPackageDependencies(root,s,x.path,x.status)
      ?{kind:'dependency',priority:'high',recommendation:'Check locked dependency installation, compatibility and existing tests in a disposable runner.'}
      :classifyPath(x.path);
    const candidates=['source','security','financial','data','interface','concurrency'].includes(c.kind)
      ?testCandidatesFor(x.path,index):[];
    return {...x,...c,testCandidates:candidates};
  }).sort((a,b)=>rank[a.priority]-rank[b.priority]||(a.path<b.path?-1:a.path>b.path?1:0));
  const after=snapshot(root,{mode,base:mode==='range'?s.baseSha:undefined,head:mode==='range'?s.headSha:undefined});
  if(after.digest!==s.digest||after.current!==s.current)limitations.push('Inputs changed during inspection; rerun.');
  limitations.push('Path and filename heuristics are not coverage or confirmed defects. Runtime behavior and untracked contents were not inspected.');
  return {schemaVersion:1,toolVersion:VERSION,kind:'verification-plan',verdict:'inconclusive',
    scope:'Advisory plan only; no project tests executed and no merge approval.',
    input:{mode,base:s.baseSha,head:s.headSha,sha256:s.digest,untrackedCount:s.untracked.length},
    summary:{changed:items.length,highPriority:items.filter(x=>x.priority==='high').length},items,findings,replayCandidates,limitations};
}
export function formatPlan(r){
  const out=['Lumi Verify | WHAT TO VERIFY',r.summary.changed+' changed paths | '+r.summary.highPriority+' high-priority | advisory only'];
  for(const x of r.items.slice(0,12)){
    out.push('['+x.priority+'] '+JSON.stringify(x.path)+' — '+x.kind);
    if(x.testCandidates.length)out.push('  Test candidates: '+x.testCandidates.map(p=>JSON.stringify(p)).join(', '));
    out.push('  '+x.recommendation);
  }
  if(r.items.length>12)out.push('… '+(r.items.length-12)+' more paths; use plan --json.');
  for(const x of r.findings.slice(0,12))out.push('[review] '+x.code+' '+JSON.stringify(x.path)+' — '+x.message);
  if(!r.items.length)out.push('No changes in selected scope; correctness is not established.');
  return out.concat(r.limitations.map(l=>'[unknown] '+JSON.stringify(l)),r.scope).join('\n')+'\n';
}
