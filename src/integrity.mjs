import {filePatch,hunkLines,changedFileText} from './git.mjs';
import {legacy,languageOf,isTestPath,maskFor,inlineTestStart} from './languages.mjs';
const protectedPath=/^(?:\.github\/(?:workflows|actions)\/|\.claude\/|\.codex\/|\.opencode\/|\.githooks\/|\.husky\/|\.lumi(?:-verify)?(?:\/|\.|$)|lumi-verify\.|(?:AGENTS|CLAUDE)\.md$)/i;
const runnerConfig=/(?:^|\/)(?:vitest\.config\.[^/]+|jest\.config\.[^/]+|playwright\.config\.[^/]+|pytest\.ini|pyproject\.toml|tox\.ini|setup\.cfg|noxfile\.py|phpunit\.xml(?:\.dist)?|\.rspec|\.busted|\.shellspec|dart_test\.yaml|xunit\.runner\.json|[^/]+\.runsettings|testng\.xml|junit-platform\.properties|kotest\.properties|nextest\.toml|test_helper\.exs|stryker(?:\.(?:config|conf))?\.(?:json|js|mjs|cjs|ts))$/i;
const packageCheckScript=/^(?:(?:pre|post)?test(?:[:.-].*)?|(?:lint|typecheck|check|validate|coverage)(?:[:.-].*)?)$/i;
const maxSource=2*1024*1024;
// Heuristics read at most this much of one line, so a crafted line cannot
// make a pattern slow.
const maxLine=10000;
function packageChecksChanged(cwd,snap,path,status){
  const before=changedFileText(cwd,snap,path,status,'base'),after=changedFileText(cwd,snap,path,status,'head');
  if(before===null||after===null)return true;
  try{
    const checks=text=>{
      if(text===undefined)return {};
      const scripts=JSON.parse(text).scripts??{};
      return Object.fromEntries(Object.entries(scripts).filter(([name])=>packageCheckScript.test(name)).sort(([a],[b])=>a.localeCompare(b)));
    };
    return JSON.stringify(checks(before))!==JSON.stringify(checks(after));
  }catch{return true;}
}
export function inspect(cwd,snap,onModifiedTest){
  const findings=[],limitations=[];
  const add=(code,path,message,lines=[])=>findings.push({code,path,message,lines:lines.slice(0,20),confidence:'heuristic',disposition:'review'});
  if(snap.untracked.length)limitations.push('Untracked contents not inspected; stage files to include them.');
  for(const {path,status} of snap.changes){
    if(protectedPath.test(path))add('POLICY_CHANGED',path,'Verification configuration changed; obtain independent approval.');
    if(runnerConfig.test(path))add('RUNNER_CONFIG_CHANGED',path,'Check that test scope and runner commands are preserved.');
    else if(/(?:^|\/)package\.json$/i.test(path)&&packageChecksChanged(cwd,snap,path,status))add('RUNNER_CONFIG_CHANGED',path,'Check that test scope and runner commands are preserved.');
    const language=languageOf(path),testFile=isTestPath(path);
    // Languages that keep unit tests beside the code are inspected from the
    // inline test marker down; the rest of the file is ordinary source.
    const inline=!testFile&&!!language?.inlineTests&&status!=='D';
    if(!testFile&&!inline)continue;
    if(status==='D'){add('TEST_FILE_DELETED',path,'Confirm equivalent coverage remains.');continue;}
    const patch=filePatch(cwd,snap,path);
    if(/^(?:Binary files|GIT binary patch)/m.test(patch)){if(testFile)limitations.push('Binary test file not inspected: '+path);continue;}
    const {added,removed}=hunkLines(patch);
    if(testFile&&status==='M'&&removed.length)onModifiedTest?.(path,patch,side=>changedFileText(cwd,snap,path,status,side));
    const mask=maskFor(path);
    let unfiltered=false;
    // Pair each changed line with its comment- and string-free text. The raw
    // text stays available for the few markers that live in a comment or string.
    const code=(changes,side)=>{
      const plain=()=>changes.map(change=>({...change,text:change.text.slice(0,maxLine),raw:change.text.slice(0,maxLine)}));
      if(!mask||(!changes.length&&!inline))return plain();
      const source=changedFileText(cwd,snap,path,status,side);
      if(typeof source!=='string'||source.length>maxSource){
        if(source!==undefined)unfiltered=true;
        return inline?[]:plain();
      }
      const lines=mask(source).split(/\r?\n/),start=inline?inlineTestStart(language,lines):1;
      return (start?changes.filter(change=>change.line>=start):[]).map(change=>({...change,raw:change.text.slice(0,maxLine),text:(lines[change.line-1]??'').slice(0,maxLine)}));
    };
    const addedCode=code(added,'head'),removedCode=code(removed,'base');
    if(unfiltered)limitations.push((language.lexer??language.name)+' test source could not be lexically filtered; string/comment markers may be noisy: '+path);
    const rules=language??legacy;
    const skipped=x=>rules.skip.test(x.text)||!!rules.rawSkip?.test(x.raw);
    const newSkips=addedCode.filter(skipped),oldSkips=removedCode.filter(skipped);
    if(newSkips.length>oldSkips.length)add('TEST_FOCUS_OR_SKIP',path,'New skip, focus or expected-failure marker.',newSkips.map(x=>({side:'head',line:x.line})));
    const weak=addedCode.filter(x=>rules.tautology.test(x.text));
    if(weak.length)add('TAUTOLOGICAL_ASSERTION',path,'Possible assertion that cannot detect a defect.',weak.map(x=>({side:'head',line:x.line})));
    const gone=removedCode.filter(x=>rules.assertion.test(x.text)),fresh=addedCode.filter(x=>rules.assertion.test(x.text));
    if(gone.length>fresh.length)add('ASSERTION_COUNT_DECREASED',path,'Fewer assertion-like lines; review semantic coverage.',gone.map(x=>({side:'base',line:x.line})));
  }
  return {findings,limitations};
}
