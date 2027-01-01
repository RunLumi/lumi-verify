import {posix} from 'node:path';
import {git,blobs,rootOf,commit} from './git.mjs';
import {languageOf,isTestPath,languageMatrix} from './languages.mjs';
import {VERSION} from './verify.mjs';

// Build and manifest files for the top-20 languages. `read` marks manifests
// whose committed text decides the state or the suggested command.
const builds=[
  {kind:'node',names:/^package\.json$/,languages:['javascript','typescript'],read:true},
  {kind:'go',names:/^go\.mod$/,languages:['go']},
  {kind:'rust',names:/^Cargo\.toml$/,languages:['rust']},
  {kind:'python',names:/^(?:pyproject\.toml|pytest\.ini|setup\.cfg|setup\.py|tox\.ini)$/,languages:['python'],read:true},
  {kind:'swift',names:/^Package\.swift$/,languages:['swift']},
  {kind:'maven',names:/^pom\.xml$/,languages:['java','kotlin','scala']},
  {kind:'gradle',names:/^build\.gradle(?:\.kts)?$/,languages:['java','kotlin','scala']},
  {kind:'dotnet',names:/\.(?:sln|slnx|csproj)$/,languages:['csharp']},
  {kind:'cmake',names:/^CMakeLists\.txt$/,languages:['c','cpp'],read:true},
  {kind:'meson',names:/^meson\.build$/,languages:['c','cpp'],read:true},
  {kind:'php',names:/^(?:composer\.json|phpunit\.xml(?:\.dist)?)$/,languages:['php'],read:true},
  {kind:'ruby',names:/^(?:Gemfile|Rakefile|[^/]+\.gemspec)$/,languages:['ruby']},
  {kind:'dart',names:/^pubspec\.yaml$/,languages:['dart'],read:true},
  {kind:'sbt',names:/^build\.sbt$/,languages:['scala']},
  {kind:'r',names:/^DESCRIPTION$/,languages:['r'],read:true},
  {kind:'elixir',names:/^mix\.exs$/,languages:['elixir']},
  {kind:'lua',names:/^(?:[^/]+\.rockspec|\.busted)$/,languages:['lua']},
  {kind:'dbt',names:/^dbt_project\.ya?ml$/,languages:['sql']},
  {kind:'shellspec',names:/^\.shellspec$/,languages:['shell']},
  {kind:'bats',names:/\.bats$/,languages:['shell']}
];
const commands={
  'node':{argv:['npm','test'],note:'Runs the project test script and its lifecycle scripts; review them first.'},
  'go':{argv:['go','test','./...'],note:'May compile and execute project code and access dependencies.'},
  'rust':{argv:['cargo','test','--locked'],note:'Requires a lockfile and may run build scripts.'},
  'pytest':{argv:['python','-m','pytest'],note:'Requires pytest in the selected environment.'},
  'unittest':{argv:['python','-m','unittest','discover'],note:'Standard-library discovery. No pytest configuration, dependency or conftest.py was found; pytest-style tests need pytest.'},
  'swift':{argv:['swift','test'],note:'May resolve dependencies and run build plugins.'},
  'maven':{argv:['mvn','test'],note:'May resolve plugins/dependencies and run project code.'},
  'gradle':{argv:['gradle','test'],note:'Review build scripts; use your trusted installed Gradle.'},
  'dotnet':{argv:['dotnet','test'],note:'Restores NuGet packages and builds first; review build targets.'},
  'cmake':{argv:['ctest','--test-dir','build','--output-on-failure'],note:'Needs a configured and built tree; ctest runs registered tests only.'},
  'meson':{argv:['meson','test','-C','build'],note:'Needs a configured build directory.'},
  'phpunit':{argv:['vendor/bin/phpunit'],note:'Requires installed Composer development dependencies.'},
  'pest':{argv:['vendor/bin/pest'],note:'Requires installed Composer development dependencies.'},
  'rspec':{argv:['bundle','exec','rspec'],note:'Requires installed gems; loads spec helpers.'},
  'rake':{argv:['bundle','exec','rake','test'],note:'Requires installed gems and a test task in the Rakefile.'},
  'dart':{argv:['dart','test'],note:'Requires resolved packages; does not run `pub get`.'},
  'flutter':{argv:['flutter','test'],note:'Requires the Flutter SDK and resolved packages.'},
  'sbt':{argv:['sbt','test'],note:'May resolve plugins/dependencies and compile the build definition.'},
  'r':{argv:['Rscript','-e','devtools::test()'],note:'Requires devtools and testthat in the selected R library.'},
  'elixir':{argv:['mix','test'],note:'Compiles the project and may need fetched dependencies.'},
  'lua':{argv:['busted'],note:'Requires busted; other Lua runners need a reviewed gate policy.'},
  'dbt':{argv:['dbt','test'],note:'Needs a configured profile and a reachable warehouse; not an offline check.'},
  'shellspec':{argv:['shellspec'],note:'Requires ShellSpec; specs run shell code.'},
  'bats':{argv:['bats','.'],note:'Requires Bats; test files run shell code.'}
};
function parsePackage(text){
  if(text===null)return {state:'unknown',reason:'Manifest exceeds supported size.'};
  try{
    const p=JSON.parse(text);
    if(!p||typeof p!=='object'||Array.isArray(p))throw Error('invalid');
    if(typeof p.scripts?.test!=='string'||!p.scripts.test.trim())return {state:'unknown',reason:'No explicit test script in committed manifest.'};
    if(/no test specified/i.test(p.scripts.test))return {state:'unknown',reason:'Manifest appears to contain a placeholder test script.'};
    return {state:'candidate',scriptPresent:true,workspace:!!p.workspaces};
  }catch{return {state:'unknown',reason:'Invalid committed package manifest.'};}
}
// Returns project details, or null when the file is not a project root.
function resolve(kind,directory,manifests,text,tree){
  const at=name=>directory==='.'?name:directory+'/'+name;
  const read=name=>text.get(at(name))??null;
  const use=(command,more={})=>({state:'candidate',...more,suggestion:commands[command]});
  const unknown=reason=>({state:'unknown',reason,suggestion:null});
  if(kind==='node'){const details=parsePackage(read('package.json'));return {...details,suggestion:details.state==='candidate'?commands.node:null};}
  if(kind==='python'){
    const configured=manifests.some(path=>posix.basename(path)==='pytest.ini'||/\bpytest\b/.test(text.get(path)??''));
    const framework=configured||['conftest.py','tests/conftest.py','test/conftest.py'].some(name=>tree.has(at(name)))?'pytest':'unittest';
    return use(framework,{framework});
  }
  if(kind==='cmake'||kind==='meson'){
    const body=read(posix.basename(manifests[0]));
    if(body===null)return unknown('Manifest exceeds supported size.');
    if(!/^\s*project\s*\(/im.test(body))return null;
    if(kind==='cmake'&&!/\b(?:enable_testing|add_test)\s*\(|\binclude\s*\(\s*CTest\s*\)/i.test(body))return unknown('No enable_testing(), include(CTest) or add_test() in the committed top-level CMakeLists.txt.');
    return use(kind);
  }
  if(kind==='php'){
    if(manifests.some(path=>/^phpunit\.xml/.test(posix.basename(path)))&&!tree.has(at('composer.json')))return use('phpunit');
    const body=read('composer.json');
    if(body===null)return unknown('Manifest exceeds supported size.');
    try{
      const p=JSON.parse(body),needs={...p?.require,...p?.['require-dev']};
      if(Object.hasOwn(needs,'pestphp/pest'))return use('pest');
      if(Object.hasOwn(needs,'phpunit/phpunit')||manifests.length>1)return use('phpunit');
      return unknown('No PHPUnit or Pest dependency and no phpunit.xml in the committed project.');
    }catch{return unknown('Invalid committed Composer manifest.');}
  }
  if(kind==='ruby')return use(tree.has(at('.rspec'))||tree.has(at('spec')+'/')?'rspec':'rake');
  if(kind==='dart'){
    const body=read('pubspec.yaml');
    if(body===null)return unknown('Manifest exceeds supported size.');
    return use(/^\s*sdk:\s*flutter\b/m.test(body)?'flutter':'dart');
  }
  if(kind==='r')return /^Package:\s*\S/m.test(read('DESCRIPTION')??'')?use('r'):null;
  return use(kind);
}
export function discover({cwd=process.cwd(),head='HEAD'}={}){
  const root=rootOf(cwd),sha=commit(root,head);
  const files=[],tree=new Set();
  for(const entry of git(root,['ls-tree','-r','-l','-z',sha]).split('\0')){
    const m=/^\d+ blob [0-9a-f]+ +(\d+)\t([\s\S]+)$/.exec(entry);
    if(!m)continue;
    files.push({path:m[2],size:Number(m[1])});tree.add(m[2]);
    // Directory markers let a resolver ask whether a folder exists.
    for(let d=posix.dirname(m[2]);d!=='.'&&!tree.has(d+'/');d=posix.dirname(d))tree.add(d+'/');
  }
  const matched=[];
  for(const file of files){
    const build=builds.find(b=>b.names.test(posix.basename(file.path)));
    if(build)matched.push({...file,build});
  }
  const groups=new Map();
  for(const file of matched.slice(0,500)){
    const directory=posix.dirname(file.path),key=JSON.stringify([directory,file.build.kind]);
    if(!groups.has(key))groups.set(key,{directory,build:file.build,files:[]});
    groups.get(key).files.push(file);
  }
  const text=blobs(root,sha,[...groups.values()].flatMap(g=>g.build.read?g.files:[]));
  const projects=[];
  for(const {directory,build,files:members} of groups.values()){
    const manifests=members.map(f=>f.path).sort();
    const details=resolve(build.kind,directory,manifests,text,tree);
    if(details)projects.push({directory,manifest:manifests[0],kind:build.kind,languages:build.languages,...details});
  }
  projects.sort((a,b)=>a.directory<b.directory?-1:a.directory>b.directory?1:a.kind.localeCompare(b.kind)||a.manifest.localeCompare(b.manifest));
  const seen=new Map();
  for(const {path} of files){
    const id=languageOf(path)?.id;
    if(!id)continue;
    const count=seen.get(id)??{files:0,testFiles:0};
    count.files++;if(isTestPath(path))count.testFiles++;seen.set(id,count);
  }
  const languages=languageMatrix().filter(x=>seen.has(x.id)).map(({id,name,inlineTests,execution,advanced})=>({id,name,...seen.get(id),inlineTests,execution,advanced}));
  const limitations=['Committed manifest discovery only. Commands are suggestions, not proof that a runner is installed or tests exist. Nested projects can overlap. No project code executed.',
    'Language counts come from file extensions and test-file naming. They are not coverage, and tests written inside source files are not counted.'];
  if(matched.length>500)limitations.push('Manifest scan truncated at 500 entries.');
  return {schemaVersion:1,toolVersion:VERSION,kind:'project-discovery',verdict:'inconclusive',
    scope:'Read-only project discovery; no tests executed.',input:{head:sha},projects,languages,limitations};
}
export function formatDiscovery(r){
  const out=['Lumi Verify | PROJECT CHECKS',r.projects.length+' committed project manifests'];
  for(const p of r.projects.slice(0,20)){
    out.push('['+p.state+'] '+p.kind+' '+JSON.stringify(p.directory));
    if(p.suggestion)out.push('  Suggested: '+p.suggestion.argv.join(' '),'  '+p.suggestion.note);
    else out.push('  '+p.reason);
  }
  if(r.projects.length>20)out.push('… more projects in --json.');
  if(r.languages.length){
    out.push('Languages found ('+r.languages.length+' of the 20 listed by `lumi-verify languages`)');
    for(const x of r.languages)out.push('  '+x.name+' · '+x.files+' files · '+x.testFiles+' test files · diff integrity: yes · test-run: '+(x.execution?.replaceAll('`','')??'not yet'));
  }
  out.push('Use test-run --trust-project for supported automatic execution, or gate for independently reviewed policies.');
  return out.concat(r.limitations,r.scope).join('\n')+'\n';
}
