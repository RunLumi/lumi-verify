import {filePatch,hunkLines,changedFileText} from './git.mjs';
import {maskJavaScriptNonCode} from './js-literals.mjs';
const protectedPath=/^(?:\.github\/(?:workflows|actions)\/|\.claude\/|\.codex\/|\.opencode\/|\.githooks\/|\.husky\/|\.lumi(?:-verify)?(?:\/|\.|$)|lumi-verify\.|(?:AGENTS|CLAUDE)\.md$)/i;
const runnerConfig=/(?:^|\/)(?:vitest\.config\.[^/]+|jest\.config\.[^/]+|playwright\.config\.[^/]+|pytest\.ini|pyproject\.toml|stryker(?:\.(?:config|conf))?\.(?:json|js|mjs|cjs|ts))$/i;
const packageCheckScript=/^(?:(?:pre|post)?test(?:[:.-].*)?|(?:lint|typecheck|check|validate|coverage)(?:[:.-].*)?)$/i;
const testPath=/(?:^|\/)(?:tests?|__tests__|specs?|integration-tests?)\/|(?:[._-](?:spec|test)\.[^/]+|(?:^|\/)test_[^/]+\.py|_test\.go)$/i;
const javascriptTest=/\.(?:[cm]?(?:js|ts))$/i;
const skip=/\b(?:it|test|describe|suite)\s*\.\s*(?:skip|only|todo)\b|(?:@pytest\.mark\.(?:skip|xfail)|\b(?:pytest\.skip|t\.Skip(?:f|Now)?|XCTSkip|unittest\.skip)\s*\()/;
const assertion=/\b(?:expect|assert(?:Equal|True|False|That|Raises|_equal)?|require\.[A-Z]\w*|assert\.[A-Z]\w*|XCTAssert\w*)\s*\(|^\s*assert\s+/;
const tautology=/\bexpect\s*\(\s*true\s*\)\s*\.\s*toBe\s*\(\s*true\s*\)|^\s*assert\s+True\s*(?:#.*)?$|\bassert\s*\(\s*true\s*\)/i;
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
function maskChangedJavaScript(cwd,snap,path,status,changes,side,limitations){
  if(!javascriptTest.test(path)||!changes.length)return changes;
  const source=changedFileText(cwd,snap,path,status,side);
  if(typeof source!=='string'||source.length>2*1024*1024){
    limitations.push('JavaScript test source could not be lexically filtered; string/comment markers may be noisy: '+path);
    return changes;
  }
  const lines=maskJavaScriptNonCode(source).split(/\r?\n/);
  return changes.map(change=>({...change,text:lines[change.line-1]??''}));
}
export function inspect(cwd,snap,onModifiedTest){
  const findings=[],limitations=[];
  const add=(code,path,message,lines=[])=>findings.push({code,path,message,lines:lines.slice(0,20),confidence:'heuristic',disposition:'review'});
  if(snap.untracked.length)limitations.push('Untracked contents not inspected; stage files to include them.');
  for(const {path,status} of snap.changes){
    if(protectedPath.test(path))add('POLICY_CHANGED',path,'Verification configuration changed; obtain independent approval.');
    if(runnerConfig.test(path))add('RUNNER_CONFIG_CHANGED',path,'Check that test scope and runner commands are preserved.');
    else if(/(?:^|\/)package\.json$/i.test(path)&&packageChecksChanged(cwd,snap,path,status))add('RUNNER_CONFIG_CHANGED',path,'Check that test scope and runner commands are preserved.');
    if(!testPath.test(path))continue;
    if(status==='D'){add('TEST_FILE_DELETED',path,'Confirm equivalent coverage remains.');continue;}
    const patch=filePatch(cwd,snap,path);
    if(/^(?:Binary files|GIT binary patch)/m.test(patch)){limitations.push('Binary test file not inspected: '+path);continue;}
    const {added,removed}=hunkLines(patch);
    if(status==='M'&&removed.length)onModifiedTest?.(path,patch,side=>changedFileText(cwd,snap,path,status,side));
    const addedCode=maskChangedJavaScript(cwd,snap,path,status,added,'head',limitations);
    const removedCode=maskChangedJavaScript(cwd,snap,path,status,removed,'base',limitations);
    const newSkips=addedCode.filter(x=>skip.test(x.text)),oldSkips=removedCode.filter(x=>skip.test(x.text));
    if(newSkips.length>oldSkips.length)add('TEST_FOCUS_OR_SKIP',path,'New skip, focus or expected-failure marker.',newSkips.map(x=>({side:'head',line:x.line})));
    const weak=addedCode.filter(x=>tautology.test(x.text));
    if(weak.length)add('TAUTOLOGICAL_ASSERTION',path,'Possible assertion that cannot detect a defect.',weak.map(x=>({side:'head',line:x.line})));
    const gone=removedCode.filter(x=>assertion.test(x.text)),fresh=addedCode.filter(x=>assertion.test(x.text));
    if(gone.length>fresh.length)add('ASSERTION_COUNT_DECREASED',path,'Fewer assertion-like lines; review semantic coverage.',gone.map(x=>({side:'base',line:x.line})));
  }
  return {findings,limitations};
}
