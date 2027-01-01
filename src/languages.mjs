// Language registry for the top-20 rollout in AGENTS.md. One entry per
// language holds everything the read-only tiers need: file extensions, test
// file names, skip/assertion/tautology heuristics and a comment/string filter.
// `execution` and `advanced` state what is validated today; never widen them
// without real positive, negative and unknown controls in CI.
import {maskJavaScriptNonCode} from './js-literals.mjs';
import {maskNonCode,rustRaw,cppRaw,swiftRaw,csharpVerbatim,luaComment,luaLongString,rubyBlock,shellComment,phpComment} from './lexical.mjs';

// Conventions shared by every stack, and the only rules for unlisted languages.
export const genericTestPath=/(?:^|\/)(?:tests?|__tests__|specs?|integration-tests?)\/|(?:[._-](?:spec|test)\.[^/]+|(?:^|\/)test_[^/]+\.py|_test\.go)$/i;
export const legacy={
  skip:/\b(?:it|test|describe|suite)\s*\.\s*(?:skip|only|todo)\b|(?:@pytest\.mark\.(?:skip|xfail)|\b(?:pytest\.skip|t\.Skip(?:f|Now)?|XCTSkip|unittest\.skip)\s*\()/,
  assertion:/\b(?:expect|assert(?:Equal|True|False|That|Raises|_equal)?|require\.[A-Z]\w*|assert\.[A-Z]\w*|XCTAssert\w*)\s*\(|^\s*assert\s+/,
  tautology:/\bexpect\s*\(\s*true\s*\)\s*\.\s*toBe\s*\(\s*true\s*\)|^\s*assert\s+True\s*(?:#.*)?$|\bassert\s*\(\s*true\s*\)/i
};

const escaped='\\';
const cComments={block:[['/*','*/']],line:['//']};
const nestedComments={block:[['/*','*/',true]],line:['//']};
const quoted=(open,more={})=>({open,escape:escaped,...more});
const javaScript={...legacy,lexer:'JavaScript',mask:path=>/\.[cm]?[jt]s$/i.test(path)?maskJavaScriptNonCode:null};
const cFamily={
  test:/(?:^|\/)(?:unit_?tests?|gtest)\/|(?:^|\/)[^/]*(?:[._-](?:tests?|unittests?|spec)|Tests?)\.(?:c|cc|cpp|cxx|h|hh|hpp|hxx)$|(?:^|\/)test[_-][^/]+\.(?:c|cc|cpp|cxx)$/,
  skip:/\bDISABLED_\w*|\bGTEST_SKIP\s*\(|\bTEST_IGNORE(?:_MESSAGE)?\s*\(|\bIGNORE_TEST\s*\(|\bdoctest\s*::\s*(?:skip|may_fail|should_fail)\b|\bunit_test\s*::\s*disabled\b|\bcr_skip(?:_test)?\s*\(|\.disabled\s*=\s*(?:true|1)\b|(?<![.\w])(?:SKIP|skip|test_skip)\s*\(|^\s*#\s*if\s+0\b/,
  // Catch2 hides or inverts a case with tags that live inside a string.
  rawSkip:/^\s*(?:TEST_CASE|TEST_CASE_METHOD|TEMPLATE_TEST_CASE|SCENARIO)\s*\([^\n]*?"(?:\[[^\]"]*\])*\[(?:\.|!hide|!shouldfail|!mayfail)[^\]"]*\]/,
  assertion:/\b(?:EXPECT|ASSERT)_\w+\s*\(|\b(?:REQUIRE|CHECK|REQUIRE_\w+|CHECK_\w+|STATIC_REQUIRE|BOOST_(?:CHECK|REQUIRE|TEST|WARN)\w*|TEST_ASSERT\w*|CU_ASSERT\w*|ck_assert\w*|cr_(?:assert|expect)\w*|assert_\w+|munit_assert\w*|g_assert\w*|FAIL|ADD_FAILURE|static_assert|assert)\s*\(/,
  tautology:/\b(?:EXPECT|ASSERT)_TRUE\s*\(\s*(?:true|1)\s*\)|\b(?:EXPECT|ASSERT)_FALSE\s*\(\s*(?:false|0)\s*\)|\b(?:EXPECT|ASSERT)_EQ\s*\(\s*(\w+)\s*,\s*\1\s*\)|\b(?:REQUIRE|CHECK|BOOST_CHECK|BOOST_TEST|BOOST_REQUIRE|TEST_ASSERT|TEST_ASSERT_TRUE|CU_ASSERT|CU_ASSERT_TRUE|ck_assert|cr_assert|assert_true|g_assert_true|g_assert|assert)\s*\(\s*(?:true|1)\s*\)|\b(?:SUCCEED|TEST_PASS)\s*\(/,
  syntax:{...cComments,literals:[cppRaw],strings:[quoted('"')],chars:true}
};
const jvmSkip='@(?:Disabled\\w*|Ignore)\\b|\\benabled\\s*=\\s*false\\b|\\bAssumptions?\\s*\\.\\s*assume\\w*\\s*\\(|\\bassume(?:True|False|That|NotNull|NoException)\\s*\\(';

export const languages=[
  {id:'python',name:'Python',extensions:['py','pyi'],
    test:/(?:^|\/)conftest\.py$|(?:^|\/)test_[^/]+\.py$|_test\.py$/,
    skip:/\bpytest\.mark\.(?:skip|skipif|xfail)\b|@(?:unittest\.)?(?:skip|skipIf|skipUnless|expectedFailure)\b|\b(?:pytest\.(?:skip|xfail|importorskip)|unittest\.skip\w*|self\.skipTest)\s*\(|\braise\s+(?:unittest\.)?SkipTest\b|\b__test__\s*=\s*False\b/,
    assertion:/^\s*assert\b|\bself\.(?:assert\w+|fail)\s*\(|\bpytest\.(?:raises|warns|fail|approx)\s*\(|\bassert_\w+\s*\(|\bexpect\s*\(/,
    tautology:/^\s*assert\s+(?:True|1|not\s+False)\s*(?:,|$)|\bassert(?:True|_true)?\s*\(\s*True\s*\)|\bassertFalse\s*\(\s*False\s*\)|^\s*assert\s+(\w+)\s*==\s*\1\s*(?:,|$)|\bassertEqual\s*\(\s*(\w+)\s*,\s*\2\s*\)/,
    syntax:{line:['#'],strings:[quoted('"""',{multiline:true}),quoted("'''",{multiline:true}),quoted('"'),quoted("'")]}},
  {id:'typescript',name:'TypeScript',extensions:['ts','mts','cts','tsx'],...javaScript,
    advanced:'Experimental: Vitest replay and mutation'},
  {id:'javascript',name:'JavaScript',extensions:['js','mjs','cjs','jsx'],...javaScript,
    execution:'exact `node --test` script',advanced:'Experimental: Vitest replay, Node and Vitest mutation'},
  {id:'java',name:'Java',extensions:['java'],
    test:/(?:^|\/)src\/(?:test|androidTest|integrationTest|it)\/|(?:^|\/)(?:Test[A-Z0-9_][^/]*|[^/]*(?:Tests?|TestCase|IT|ITCase|Spec))\.java$/,
    skip:new RegExp(jvmSkip),
    assertion:/\bassert\w*\s*\(|\b(?:verify\w*|fail|expectThrows|then|expect)\s*\(|^\s*assert\s/,
    tautology:/\bassert(?:True|That)?\s*\(\s*true\s*\)|\bassertFalse\s*\(\s*false\s*\)|\bassert(?:Equals|Same)\s*\(\s*(\w+)\s*,\s*\1\s*\)|^\s*assert\s+true\s*;/,
    syntax:{...cComments,strings:[quoted('"""',{multiline:true}),quoted('"')],chars:true}},
  {id:'csharp',name:'C#',extensions:['cs'],
    test:/(?:^|\/)[^/]*(?:Tests?|Specs)\/|(?:^|\/)[^/]*(?:Tests?|Specs?|Fixture)\.cs$/,
    skip:/\bSkip\s*=|(?:\[|,)\s*(?:Ignore|Explicit)(?:Attribute)?\s*[\](,]|\bAssert\s*\.\s*(?:Ignore|Inconclusive|Skip\w*)\s*\(|\bSkip\s*\.\s*(?:If|IfNot|When|Unless)\s*\(/,
    assertion:/\b\w*Assert\s*\.\s*\w+|\.\s*Should\w*\s*\(|\.\s*(?:Verify\w*|Received|DidNotReceive)\s*[(<]|\bShould\s*\./,
    tautology:/\bAssert\s*\.\s*(?:True|IsTrue|That)\s*\(\s*true\s*\)|\bAssert\s*\.\s*(?:False|IsFalse)\s*\(\s*false\s*\)|\bAssert\s*\.\s*(?:Equal|AreEqual|Same|AreSame)\s*\(\s*(\w+)\s*,\s*\1\s*\)|\bAssert\s*\.\s*Pass\s*\(|\btrue\s*\.\s*Should\s*\(\s*\)\s*\.\s*BeTrue\s*\(/,
    syntax:{...cComments,literals:[csharpVerbatim],strings:[quoted('"""',{multiline:true,escape:null}),quoted('"')],chars:true}},
  {id:'cpp',name:'C++',extensions:['cpp','cc','cxx','hpp','hh','hxx'],...cFamily},
  {id:'c',name:'C',extensions:['c','h'],...cFamily},
  {id:'go',name:'Go',extensions:['go'],
    test:/_test\.go$/,
    skip:/\b\w+\.Skip(?:f|Now)?\s*\(|\b[XPF](?:It|Describe|Context|Specify|When|Entry|DescribeTable)\s*\(|(?<![.\w])Skip\s*\(|,\s*(?:Pending|Focus)\s*[,)]/,
    // A build constraint is a comment, and it removes the whole file from the run.
    rawSkip:/^\/\/go:build\s+(?:ignore|never)\b|^\/\/\s*\+build\s+ignore\b/,
    assertion:/\b(?:assert|require|is|qt|should|check|td)\s*\.\s*[A-Z]\w*\s*\(|\b(?:t|b|tb|f|s|c|tt|suite)\.(?:Error|Errorf|Fatal|Fatalf|Fail|FailNow)\s*\(|(?<![.\w])(?:Expect|Eventually|Consistently)\s*\(|\bcmp\.(?:Diff|Equal)\s*\(/,
    tautology:/\b(?:assert|require)\s*\.\s*True\s*\(\s*\w+\s*,\s*true\s*[,)]|\b(?:assert|require)\s*\.\s*False\s*\(\s*\w+\s*,\s*false\s*[,)]|\b(?:assert|require)\s*\.\s*Equal\s*\(\s*\w+\s*,\s*(\w+)\s*,\s*\1\s*[,)]|\bExpect\s*\(\s*true\s*\)\s*\.\s*To\s*\(\s*BeTrue\s*\(/,
    syntax:{...cComments,strings:[{open:'`',escape:null,multiline:true},quoted('"')],chars:true},
    execution:'`go test -json`'},
  {id:'rust',name:'Rust',extensions:['rs'],
    test:/(?:^|\/)(?:tests?|[^/]+_tests?)\.rs$/,
    // Unit tests usually sit in the source file below #[cfg(test)].
    inlineTests:/^\s*#\s*\[\s*cfg\s*\(\s*test\s*\)\s*\]/,
    skip:/#\s*!?\[\s*(?:ignore\b|cfg_attr\s*\([^\]]*\bignore\b)|#\s*!?\[\s*cfg\s*\(\s*(?:any\s*\(\s*\)|false)\s*\)/,
    assertion:/\b\w*assert\w*!\s*[(\[{]|#\s*\[\s*should_panic\b|\bpanic!\s*\(/,
    tautology:/\bassert!\s*\(\s*true\s*[,)]|\bassert_eq!\s*\(\s*(\w+)\s*,\s*\1\s*[,)]|\bassert!\s*\(\s*(\w+)\s*==\s*\2\s*[,)]/,
    syntax:{...nestedComments,literals:[rustRaw],strings:[quoted('"',{multiline:true})],chars:true}},
  {id:'php',name:'PHP',extensions:['php','phpt'],
    test:/(?:^|\/)[^/]*(?:Test|Cest|Cept)\.php$|\.phpt$/,
    skip:/\bmarkTest(?:Skipped|Incomplete)\s*\(|->\s*(?:skip|todo|only|skipOn\w+)\s*\(/i,
    assertion:/\bassert\w*\s*\(|\bexpect\w*\s*\(|->\s*(?:should\w*|to[A-Z]\w*)\s*\(|\bfail\s*\(/,
    tautology:/\bassertTrue\s*\(\s*true\s*\)|\bassertFalse\s*\(\s*false\s*\)|\bassert(?:Equals|Same)\s*\(\s*(\$?\w+)\s*,\s*\1\s*\)|\bexpect\s*\(\s*true\s*\)\s*->\s*(?:toBeTrue\s*\(|toBe\s*\(\s*true\s*\))|\bexpectNotToPerformAssertions\s*\(/i,
    syntax:{...cComments,line:['//','#'],lineGuard:phpComment,strings:[quoted('"',{multiline:true}),quoted("'",{multiline:true})],heredoc:/<<<[ \t]*(['"]?)([A-Za-z_]\w*)\1/y}},
  {id:'swift',name:'Swift',extensions:['swift'],
    test:/(?:^|\/)[^/]*Tests?\/|(?:^|\/)[^/]*(?:Tests?|Spec)\.swift$/,
    skip:/\bXCTSkip(?:If|Unless)?\b|\bXCTExpectFailure\s*\(|\.disabled\s*\(|\.enabled\s*\(\s*if\s*:|\bwithKnownIssue\b|(?<![.\w])(?:[xf](?:it|describe|context)|pending)\s*\(/,
    assertion:/\bXCT(?:Assert\w*|Fail|Unwrap)\s*\(|#(?:expect|require)\s*[({]|\bexpect\s*[({]|\bIssue\s*\.\s*record\s*\(|\bassert\w*\s*\(/,
    tautology:/\bXCTAssert(?:True)?\s*\(\s*true\s*[,)]|\bXCTAssertFalse\s*\(\s*false\s*[,)]|\bXCTAssert(?:Equal|Identical)\s*\(\s*(\w+)\s*,\s*\1\s*[,)]|#expect\s*\(\s*true\s*[,)]|#expect\s*\(\s*(\w+)\s*==\s*\2\s*[,)]|\bexpect\s*\(\s*true\s*\)\s*\.\s*to\s*\(\s*beTrue\s*\(/,
    syntax:{...nestedComments,literals:[swiftRaw],strings:[quoted('"""',{multiline:true}),quoted('"')]}},
  {id:'kotlin',name:'Kotlin',extensions:['kt','kts'],
    test:/(?:^|\/)src\/(?:test|\w+Test|it)\/|(?:^|\/)[^/]*(?:Tests?|Spec|IT)\.kts?$/,
    skip:new RegExp(jvmSkip+'|(?<![.\\w])x(?:it|test|describe|context|should|given|when|then|scenario|feature|expect)\\s*[({]'),
    assertion:/\bassert\w*\s*[({<]|\bshould\w*\b|\b(?:verify\w*|coVerify\w*|expect\w*|fail)\s*[({<]/,
    tautology:/\bassert(?:True)?\s*\(\s*true\s*\)|\bassertFalse\s*\(\s*false\s*\)|\bassert(?:Equals|Same)\s*\(\s*(\w+)\s*,\s*\1\s*\)|(?<![.\w])(\w+)\s+shouldBe\s+\2\s*$/,
    syntax:{...nestedComments,strings:[quoted('"""',{multiline:true,escape:null}),quoted('"')],chars:true}},
  {id:'ruby',name:'Ruby',extensions:['rb','rake'],
    test:/(?:^|\/)test_[^/]+\.rb$|_(?:spec|test)\.rb$/,
    skip:/^\s*[xf](?:it|describe|context|specify|example|feature|scenario)\b|^\s*(?:skip|pending)\b|\b(?:skip|pending|focus)\s*:(?!\s*(?:false|nil)\b)|(?<![:\w]):(?:skip|pending|focus)\b|\bomit(?:_if|_unless)?\b/,
    assertion:/\bexpect\s*[({]|\b(?:assert|refute)(?:_\w+)?\b|\.(?:should|should_not|must_\w+|wont_\w+)\b|\b(?:is_expected|flunk)\b/,
    tautology:/\bexpect\s*\(\s*true\s*\)\s*\.\s*to\s+(?:(?:eq|eql|equal|be)\s*\(?\s*true\b|be_truthy\b)|^\s*assert\s*\(?\s*true\s*\)?\s*$|\bassert_equal\s*\(?\s*(\w+)\s*,\s*\1\s*\)?\s*$|\bexpect\s*\(\s*(\w+)\s*\)\s*\.\s*to\s+eq\s*\(?\s*\2\s*\)?\s*$/,
    syntax:{literals:[rubyBlock],line:['#'],strings:[quoted('"'),quoted("'")],heredoc:/<<[~-]?(['"`]?)([A-Z_][A-Z0-9_]*)\1/y}},
  {id:'dart',name:'Dart',extensions:['dart'],
    test:/(?:^|\/)(?:integration_test|test_driver)\/|_test\.dart$/,
    skip:/\bskip\s*:(?!\s*(?:false|null)\b)|@Skip\b|\bsolo\s*:\s*true\b|\bmarkTestSkipped\s*\(/,
    assertion:/\bexpect(?:Later|LaterSync|Async\w*)?\s*\(|\b(?:verify\w*|fail|assert|check)\s*\(/,
    tautology:/\bexpect\s*\(\s*true\s*,\s*(?:isTrue|true|equals\s*\(\s*true\s*\))\s*[,)]|\bexpect\s*\(\s*false\s*,\s*(?:isFalse|false)\s*[,)]|\bexpect\s*\(\s*(\w+)\s*,\s*(?:equals\s*\(\s*)?\1\s*\)?\s*[,)]/,
    syntax:{...nestedComments,strings:[quoted("'''",{multiline:true}),quoted('"""',{multiline:true}),quoted("'"),quoted('"')]}},
  {id:'sql',name:'SQL',extensions:['sql'],
    test:/(?:^|\/)t\/[^/]+\.sql$|(?:^|\/)test_[^/]+\.sql$/,
    skip:/\b(?:skip|todo|todo_start|todo_skip)\s*\(|\benabled\s*=\s*false\b/i,
    // utPLSQL annotations are comments.
    rawSkip:/^\s*--\s*%\s*disabled\b/i,
    assertion:/\b(?:ok|is|isnt|matches|doesnt_match|alike|unalike|cmp_ok|pass|fail|lives_ok|is_empty|isnt_empty|row_eq|fk_ok|throws_(?:ok|like|ilike|matching|imatching)|performs_(?:ok|within)|results_(?:eq|ne)|(?:set|bag)_(?:eq|ne|has|hasnt)|has_\w+|hasnt_\w+|col_\w+|\w+_(?:is|isnt|are|ok))\s*\(|\btSQLt\s*\.\s*(?:Assert\w*|Fail|Expect\w*)\b|\but\s*\.\s*(?:expect|fail)\s*\(|^\s*assert\b|\braise\s+exception\b/i,
    tautology:/\bok\s*\(\s*true\s*[,)]|\bis\s*\(\s*(\w+)\s*,\s*\1\s*[,)]|^\s*assert\s+true\s*[;,]|\bselect\s+pass\s*\(/i,
    syntax:{block:[['/*','*/',true]],line:['--'],strings:[{open:"'",escape:'double'}]}},
  {id:'shell',name:'Shell (Bash/POSIX)',extensions:['sh','bash','bats'],
    test:/\.bats$|(?:^|\/)test[_-][^/]+\.(?:sh|bash)$|(?:^|\/)t\/[^/]+\.sh$/,
    skip:/^\s*(?:skip|startSkipping)\b|^\s*(?:Skip|Pending|Todo)\b|^\s*[xf](?:It|Describe|Context|Example|Specify|ExampleGroup)\b|\btest_expect_failure\b|\bskip_all\s*=/,
    rawSkip:/^\s*#\s*bats\s+(?:file_tags|test_tags)\s*=.*\bbats:focus\b/,
    assertion:/^\s*(?:assert|refute)\w*\b|^\s*\[\[?\s|^\s*test\s|\bshould\b|^\s*(?:fail|flunk)\b|\btest_(?:expect_success|cmp|must_fail|path_is_\w+|line_count)\b|\|\|\s*(?:fail|exit|return|die)\b/,
    tautology:/^\s*\[\[?\s+(\S+)\s+(?:-eq|==?)\s+\1\s+\]\]?\s*$|^\s*\[\[?\s+(?:1|true|-n\s+1)\s+\]\]?\s*$|^\s*(?:assert|assertTrue)\s+true\s*$|^\s*assertEquals\s+(\S+)\s+\2\s*$/,
    syntax:{line:['#'],lineGuard:shellComment,strings:[quoted('"',{multiline:true}),{open:"'",escape:null,multiline:true}],heredoc:/(?<!<)<<-?[ \t]*\\?(["']?)([A-Za-z_]\w*)\1/y,codeEscape:true}},
  {id:'scala',name:'Scala',extensions:['scala','sc'],
    test:/(?:^|\/)src\/(?:test|it)\/|(?:^|\/)[^/]*(?:Tests?|Spec|Suite|Props|IT)\.scala$/,
    skip:/@Ignore\b|\bignore\b|\bpending(?:UntilFixed)?\b|\.(?:ignore|only|fail|flaky)\b|\bskipped\b|(?<![.\w])(?:cancel|assume)\s*\(/,
    assertion:/\bassert\w*\s*[({\[]|\b(?:should\w*|must\w*)\b|\b(?:intercept|expect\w*|fail|verify)\s*[({\[]|===/,
    tautology:/\bassert\s*\(\s*true\s*\)|\bassertEquals\s*\(\s*(\w+)\s*,\s*\1\s*\)|\bassert\s*\(\s*(\w+)\s*===?\s*\2\s*\)|\btrue\s+(?:shouldBe|mustBe|should\s+be|must\s+be)\s*\(?\s*true\b/,
    syntax:{...nestedComments,strings:[quoted('"""',{multiline:true,escape:null}),quoted('"')],chars:true}},
  {id:'r',name:'R',extensions:['r'],
    test:/(?:^|\/)inst\/tinytest\/|(?:^|\/)test[-_][^/]+\.r$/i,
    skip:/\bskip(?:_\w+)?\s*\(|\bexit_(?:file|if_not)\s*\(/,
    assertion:/\bexpect_\w+\s*\(|\b(?:stopifnot|checkEquals|checkTrue|checkIdentical|checkException|assert\w*|fail)\s*\(/,
    tautology:/\bexpect_true\s*\(\s*(?:TRUE|T)\s*\)|\bexpect_false\s*\(\s*(?:FALSE|F)\s*\)|\bexpect_(?:equal|identical)\s*\(\s*([\w.]+)\s*,\s*\1\s*\)|\bstopifnot\s*\(\s*TRUE\s*\)|\bsucceed\s*\(\s*\)/,
    syntax:{line:['#'],strings:[quoted('"'),quoted("'")]}},
  {id:'elixir',name:'Elixir',extensions:['ex','exs'],
    test:/_test\.exs$/,
    skip:/@(?:tag|moduletag|describetag)\s+(?::(?:skip|pending|wip|todo)\b|(?:skip|pending)\s*:)|\bExUnit\.configure\s*\(.*\bexclude\b/,
    assertion:/\b(?:assert|refute)(?:_\w+)?\b|\bflunk\b|\bcatch_(?:throw|exit|error)\b/,
    tautology:/^\s*assert\s*\(?\s*true\s*\)?\s*$|^\s*refute\s*\(?\s*false\s*\)?\s*$|^\s*assert\s*\(?\s*(\w+)\s*==\s*\1\s*\)?\s*$/,
    syntax:{line:['#'],strings:[quoted('"""',{multiline:true}),quoted("'''",{multiline:true}),quoted('"'),quoted("'")]}},
  {id:'lua',name:'Lua',extensions:['lua'],
    test:/(?:^|\/)test_[^/]+\.lua$|_(?:spec|test)\.lua$/,
    skip:/\bpending\b|\bx(?:it|describe|context|insulate|expose)\b|(?<![\w])(?:lu\.|luaunit\.)?skip(?:If)?\s*\(/,
    assertion:/\bassert\w*\s*[(.:]|\bexpect\s*\(|\bfail\s*\(/,
    tautology:/\bassert\s*\(\s*true\s*\)|\bassert\.(?:is_true|True|truthy|is_truthy)\s*\(\s*true\s*\)|\bassert\.(?:are\.)?(?:equals?|same)\s*\(\s*(\w+)\s*,\s*\1\s*\)|\bassert(?:True|IsTrue)\s*\(\s*true\s*\)|\bassertEquals\s*\(\s*(\w+)\s*,\s*\2\s*\)/,
    syntax:{literals:[luaComment,luaLongString],strings:[quoted('"'),quoted("'")]}}
];

const byExtension=new Map(languages.flatMap(language=>language.extensions.map(extension=>[extension,language])));
export const languageOf=path=>byExtension.get(/\.([A-Za-z0-9]+)$/.exec(path)?.[1].toLowerCase())??null;
export const isTestPath=path=>genericTestPath.test(path)||!!languageOf(path)?.test?.test(path);
// Returns a function that blanks comments and string literals, or null when
// this path has no lexical filter (JSX, TSX and unlisted languages).
export function maskFor(path){
  const language=languageOf(path);
  if(!language)return null;
  if(language.mask)return language.mask(path);
  return source=>maskNonCode(source,language.syntax);
}
// First 1-based line of the inline test region in already-masked lines, or 0.
export const inlineTestStart=(language,lines)=>lines.findIndex(line=>language.inlineTests.test(line))+1;

const tierOne='`doctor`, `review`, `pr-report`';
export const languageMatrix=()=>languages.map(({id,name,extensions,execution,advanced,inlineTests,mask})=>({
  id,name,extensions,
  integrity:tierOne,
  lexicalFilter:mask?'strings, comments, regexes and templates (not JSX or TSX)':'strings and comments',
  inlineTests:!!inlineTests,
  execution:execution??null,advanced:advanced??null
}));
export function formatLanguages(matrix=languageMatrix()){
  const out=['Lumi Verify | LANGUAGE SUPPORT','Tier 1 is read-only. Tier 2 needs test-run --trust-project. Tier 3 needs an explicitly trusted run.'];
  for(const x of matrix)out.push(x.name+' (.'+x.extensions.join(', .')+')',
    '  Tier 1 discovery and diff integrity: '+x.integrity.replaceAll('`',''),
    '  Tier 2 native execution: '+(x.execution?.replaceAll('`','')??'not yet; use gate with a reviewed policy'),
    '  Tier 3 replay and mutation: '+(x.advanced?.replaceAll('`','')??'not yet'));
  return out.join('\n')+'\n';
}
