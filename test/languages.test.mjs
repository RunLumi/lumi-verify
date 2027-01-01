import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync,mkdirSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {plan,classifyPath} from '../src/plan.mjs';
import {discover,formatDiscovery} from '../src/discover.mjs';
import {testRun} from '../src/test-run.mjs';
import {languages,languageMatrix,languageOf,isTestPath,maskFor} from '../src/languages.mjs';
import {gitText as git} from '../integration-tests/git-fixture.mjs';

// Owner directive of 2027-01-01 in AGENTS.md, in its order.
const top20=['python','typescript','javascript','java','csharp','cpp','c','go','rust','php','swift','kotlin','ruby','dart','sql','shell','scala','r','elixir','lua'];

// One realistic test file per language. `assertion` is the line under test.
// `skip` adds a real marker. `hidden` repeats marker and tautology text only
// inside comments and string literals, where it must stay silent.
const controls={
  python:{path:'test_orders.py',before:['import pytest','','def test_total():'],assertion:'    assert total([1, 2]) == 3',after:[],
    skip:['@pytest.mark.skip(reason="flaky")','def test_later():','    pass'],
    hidden:['# @pytest.mark.skip and assert True','NOTE = "pytest.skip(\'x\') assert True"','DOC = """','@unittest.skip','assert True','"""',"RAW = r'self.skipTest(\"x\")'"],
    tautology:'    assert True',commented:'    # assert total([1, 2]) == 3'},
  typescript:{path:'cart.test.ts',before:['test("total",()=>{'],assertion:'  expect(total([1,2])).toBe(3);',after:['});'],
    skip:['test.skip("later",()=>{});'],
    hidden:['// test.skip("x") expect(true).toBe(true)','const note="it.only(\'y\') expect(true).toBe(true)";','const text=`describe.skip expect(true).toBe(true)`;'],
    tautology:'  expect(true).toBe(true);',commented:'  // expect(total([1,2])).toBe(3);'},
  javascript:{path:'cart.test.mjs',before:['test("total",()=>{'],assertion:'  expect(total([1,2])).toBe(3);',after:['});'],
    skip:['describe.only("later",()=>{});'],
    hidden:['/* it.skip("x") expect(true).toBe(true) */','const note=\'test.todo("y")\';','const pattern=/test.skip\\(/;'],
    tautology:'  expect(true).toBe(true);',commented:'  // expect(total([1,2])).toBe(3);'},
  java:{path:'OrderServiceTest.java',before:['class OrderServiceTest {','  @Test void total() {'],assertion:'    assertEquals(3, service.total(1, 2));',after:['  }','}'],
    skip:['  @Disabled("flaky")','  @Test void later() {}'],
    hidden:['  // @Disabled("x") assertTrue(true);','  String note = "@Ignore assertTrue(true)";','  /* @Ignore','     assertTrue(true); */','  char quote = \'"\'; // @Disabled','  String block = """','    @Disabled','    assertTrue(true);','    """;'],
    tautology:'    assertTrue(true);',commented:'    // assertEquals(3, service.total(1, 2));'},
  csharp:{path:'OrderTests.cs',before:['public class OrderTests {','  [Fact] public void Total() {'],assertion:'    Assert.Equal(3, Calc.Total(1, 2));',after:['  }','}'],
    skip:['  [Fact(Skip = "flaky")] public void Later() {}'],
    hidden:['  // [Fact(Skip = "x")] Assert.True(true);','  string a = "[Ignore] Skip = Assert.True(true)";','  string b = @"C:\\tests\\ [Ignore(""x"")] Skip = Assert.Pass()";','  /* [Explicit] Assert.Pass(); */','  char quote = \'"\'; // Skip ='],
    tautology:'    Assert.True(true);',commented:'    // Assert.Equal(3, Calc.Total(1, 2));'},
  cpp:{path:'order_test.cpp',before:['TEST(Order, Total) {'],assertion:'  EXPECT_EQ(3, total(1, 2));',after:['}'],
    skip:['TEST(Order, DISABLED_Rounding) {}'],
    hidden:['// TEST(Order, DISABLED_x) GTEST_SKIP(); EXPECT_TRUE(true);','const char* note = "DISABLED_name GTEST_SKIP() EXPECT_TRUE(true)";','const char* raw = R"(GTEST_SKIP(); "quoted" EXPECT_TRUE(true))";','char quote = \'"\'; /* DISABLED_y */','int big = 1\'000\'000; // GTEST_SKIP()'],
    tautology:'  EXPECT_TRUE(true);',commented:'  // EXPECT_EQ(3, total(1, 2));'},
  c:{path:'test_order.c',before:['void test_total(void) {'],assertion:'  TEST_ASSERT_EQUAL(3, total(1, 2));',after:['}'],
    skip:['  TEST_IGNORE_MESSAGE("later");'],
    hidden:['/* TEST_IGNORE(); TEST_ASSERT(1);','   #if 0 */','const char *note = "TEST_IGNORE() TEST_ASSERT(1)";','// #if 0'],
    tautology:'  TEST_ASSERT(1);',commented:'  /* TEST_ASSERT_EQUAL(3, total(1, 2)); */'},
  go:{path:'order_test.go',before:['package orders','func TestTotal(t *testing.T) {'],assertion:'\tif got := Total(1, 2); got != 3 { t.Fatalf("got %d", got) }',after:['}'],
    skip:['func TestLater(t *testing.T) { t.Skip("flaky") }'],
    hidden:['// t.Skip("x") assert.True(t, true)','var note = "t.Skip() assert.True(t, true)"','var raw = `t.Skip("y")','assert.True(t, true)`','var quote = \'"\' // t.Skipf("z")'],
    tautology:'\tassert.True(t, true)',commented:'\t// if got := Total(1, 2); got != 3 { t.Fatalf("got %d", got) }'},
  rust:{path:'tests/order.rs',before:['#[test]','fn total_adds() {'],assertion:'    assert_eq!(total(1, 2), 3);',after:['}'],
    skip:['#[test]','#[ignore = "flaky"]','fn later() {}'],
    hidden:['// #[ignore] assert!(true);','/* outer /* #[ignore] */ assert!(true); */','const NOTE: &str = "#[ignore] assert!(true)";','const RAW: &str = r#"#[ignore] "quoted" assert!(true)"#;','fn keep<\'a>(x: &\'a str) -> &\'a str { x } // #[ignore]','const QUOTE: char = \'"\';','const MULTI: &str = "first','#[ignore]','assert!(true)";'],
    tautology:'    assert!(true);',commented:'    // assert_eq!(total(1, 2), 3);'},
  php:{path:'OrderTest.php',before:['<?php','class OrderTest extends TestCase {','    public function testTotal(): void {'],assertion:'        $this->assertSame(3, total(1, 2));',after:['    }','}'],
    skip:['    public function testLater(): void { $this->markTestSkipped("flaky"); }'],
    hidden:['    // $this->markTestSkipped("x"); $this->assertTrue(true);','    # markTestIncomplete()','    const NOTE = "markTestSkipped() assertTrue(true)";','    const SINGLE = \'it\\\'s ->skip() assertTrue(true)\';','    const DOC = <<<EOT','markTestSkipped();','assertTrue(true);','EOT;'],
    tautology:'        $this->assertTrue(true);',commented:'        // $this->assertSame(3, total(1, 2));'},
  swift:{path:'OrderTests.swift',before:['final class OrderTests: XCTestCase {','  func testTotal() throws {'],assertion:'    XCTAssertEqual(total(1, 2), 3)',after:['  }','}'],
    skip:['  func testLater() throws { throw XCTSkip("flaky") }'],
    hidden:['  // throw XCTSkip("x") XCTAssertTrue(true)','  /* outer /* XCTSkip */ XCTAssert(true) */','  let note = "XCTSkip() XCTAssertTrue(true)"','  let raw = #"XCTSkip "quoted" XCTAssertTrue(true)"#','  let block = """','    XCTSkip()','    XCTAssertTrue(true)','    """'],
    tautology:'    XCTAssertTrue(true)',commented:'    // XCTAssertEqual(total(1, 2), 3)'},
  kotlin:{path:'OrderTest.kt',before:['class OrderTest {','  @Test fun total() {'],assertion:'    assertEquals(3, total(1, 2))',after:['  }','}'],
    skip:['  @Disabled("flaky")','  @Test fun later() {}'],
    hidden:['  // @Disabled assertTrue(true)','  /* outer /* @Ignore */ assertTrue(true) */','  val note = "@Disabled assertTrue(true)"','  val raw = """','    @Ignore','    assertTrue(true)','    """','  val quote = \'"\' // @Ignore'],
    tautology:'    assertTrue(true)',commented:'    // assertEquals(3, total(1, 2))'},
  ruby:{path:'order_spec.rb',before:['RSpec.describe Order do','  it "adds" do'],assertion:'    expect(total(1, 2)).to eq(3)',after:['  end','end'],
    skip:['  xit "rounds" do','  end'],
    hidden:['# xit "x" do; skip; expect(true).to eq(true)','note = "skip: true pending expect(true).to eq(true)"','single = \'xit :skip\'','doc = <<~TEXT','  skip','  pending','  xit "never"','TEXT','=begin','skip','xit "documentation"','=end'],
    tautology:'    expect(true).to eq(true)',commented:'    # expect(total(1, 2)).to eq(3)'},
  dart:{path:'order_test.dart',before:['void main() {','  test(\'total\', () {'],assertion:'    expect(total(1, 2), 3);',after:['  });','}'],
    skip:['  test(\'later\', () {}, skip: \'flaky\');'],
    hidden:['  // test(\'x\', () {}, skip: true); expect(true, isTrue);','  /* outer /* skip: true */ solo: true */','  const note = \'skip: true expect(true, isTrue)\';','  const other = "solo: true";','  const block = \'\'\'','skip: true','expect(true, isTrue);','\'\'\';','  test(\'kept\', () {}, skip: false);'],
    tautology:'    expect(true, isTrue);',commented:'    // expect(total(1, 2), 3);'},
  sql:{path:'t/orders.sql',before:['BEGIN;','SELECT plan(1);'],assertion:'SELECT is(order_total(1, 2), 3, \'total\');',after:['ROLLBACK;'],
    skip:['SELECT skip(\'flaky\', 1);'],
    hidden:['-- SELECT skip(\'x\'); SELECT ok(true);','/* outer /* todo(\'y\') */ ok(true) */','SELECT diag(\'skip(1) ok(true, it\'\'s fine) enabled = false\');'],
    tautology:'SELECT ok(true, \'always\');',commented:'-- SELECT is(order_total(1, 2), 3, \'total\');'},
  shell:{path:'orders.bats',before:['@test "total" {','  run total 1 2'],assertion:'  [ "$output" -eq 3 ]',after:['}'],
    skip:['@test "later" {','  skip "flaky"','}'],
    hidden:['# skip "x"','note="skip this [ 1 -eq 1 ]"','single=\'skip it\'','cat <<EOF','skip','[ 1 -eq 1 ]','EOF','text="first','skip','last"','count=$# shifted=$((1 << 2))','echo don\\\'t'],
    tautology:'  [ 1 -eq 1 ]',commented:'  # [ "$output" -eq 3 ]'},
  scala:{path:'OrderSpec.scala',before:['class OrderSpec extends AnyFunSuite {','  test("total") {'],assertion:'    assert(total(1, 2) == 3)',after:['  }','}'],
    skip:['  ignore("later") {}'],
    hidden:['  // ignore("x") pending assert(true)','  /* outer /* pending */ assert(true) */','  val note = "ignore pending assert(true)"','  val raw = """','    ignore','    assert(true)','    """','  val quote = \'"\' // pending'],
    tautology:'    assert(true)',commented:'    // assert(total(1, 2) == 3)'},
  r:{path:'test-orders.R',before:['test_that("total adds", {'],assertion:'  expect_equal(total(1, 2), 3)',after:['})'],
    skip:['test_that("later", {','  skip_on_cran()','})'],
    hidden:['# skip("x") expect_true(TRUE)','note <- "skip() expect_true(TRUE)"','other <- \'skip_if(TRUE)\''],
    tautology:'  expect_true(TRUE)',commented:'  # expect_equal(total(1, 2), 3)'},
  elixir:{path:'order_test.exs',before:['defmodule OrderTest do','  use ExUnit.Case','  test "total" do'],assertion:'    assert Orders.total(1, 2) == 3',after:['  end','end'],
    skip:['  @tag :skip','  test "later" do','  end'],
    hidden:['  # @tag :skip','  # assert true','  @note "@tag :skip assert true"','  @doc """','  @tag :skip','  assert true','  """'],
    tautology:'    assert true',commented:'    # assert Orders.total(1, 2) == 3'},
  lua:{path:'order_spec.lua',before:['describe("order", function()','  it("adds", function()'],assertion:'    assert.are.equal(3, total(1, 2))',after:['  end)','end)'],
    skip:['  pending("later")'],
    hidden:['-- pending("x") assert(true)','--[[ pending("y")','assert(true) ]]','--[==[ xit("z") ]==]','local note = "pending xit assert(true)"','local long = [[','pending','assert(true)',']]'],
    tautology:'    assert(true)',commented:'    -- assert.are.equal(3, total(1, 2))'}
};
const file=(c,{assertion=c.assertion,extra=[]}={})=>[...c.before,assertion,...c.after,...extra].join('\n')+'\n';
function repository(t){
  const dir=mkdtempSync(join(tmpdir(),'lumi-languages-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const cwd=join(dir,'repo');git(dir,'init','-q','-b','main',cwd);
  git(cwd,'config','user.name','Lumi');git(cwd,'config','user.email','test@example.invalid');git(cwd,'config','commit.gpgsign','false');git(cwd,'config','core.autocrlf','false');
  const write=(path,text)=>{mkdirSync(dirname(join(cwd,path)),{recursive:true});writeFileSync(join(cwd,path),text);};
  const save=(message,files)=>{for(const [path,text] of Object.entries(files))write(path,text);git(cwd,'add','-A');git(cwd,'commit','-qm',message);return git(cwd,'rev-parse','HEAD');};
  return {cwd,save};
}
const codes=(report,path)=>report.findings.filter(f=>f.path===path).map(f=>f.code);

test('registry lists exactly the 20 directed languages with complete Tier 1 rules',()=>{
  assert.deepEqual(languages.map(x=>x.id),top20);
  assert.deepEqual(Object.keys(controls),top20);
  const extensions=languages.flatMap(x=>x.extensions);
  assert.equal(new Set(extensions).size,extensions.length,'an extension maps to one language');
  for(const x of languages){
    for(const rule of ['skip','assertion','tautology'])assert.ok(x[rule] instanceof RegExp&&!x[rule].global&&!x[rule].sticky,x.id+' '+rule);
    assert.ok(x.mask||x.syntax,x.id+' has a lexical filter');
    assert.equal(languageOf(controls[x.id].path)?.id,x.id);
    assert.ok(isTestPath(controls[x.id].path),x.id+' test path');
  }
});
test('every language flags an added skip, a tautology and a commented-out assertion, and ignores marker text in comments and strings',t=>{
  const r=repository(t),all=entry=>Object.fromEntries(top20.map(id=>[controls[id].path,entry(controls[id])]));
  const base=r.save('base',all(c=>file(c)));
  const skip=r.save('skip',all(c=>file(c,{extra:c.skip})));
  const hidden=r.save('hidden',all(c=>file(c,{extra:c.hidden})));
  const tautology=r.save('tautology',all(c=>file(c,{assertion:c.tautology})));
  const commented=r.save('commented',all(c=>file(c,{assertion:c.commented})));
  const reports=Object.fromEntries(Object.entries({skip,hidden,tautology,commented}).map(([name,head])=>[name,plan({cwd:r.cwd,mode:'range',base,head})]));
  for(const id of top20){
    const {path}=controls[id];
    assert.deepEqual(codes(reports.skip,path),['TEST_FOCUS_OR_SKIP'],id+' positive skip control');
    assert.deepEqual(codes(reports.hidden,path),[],id+' negative control: markers in comments and strings');
    assert.ok(codes(reports.tautology,path).includes('TAUTOLOGICAL_ASSERTION'),id+' tautology control');
    assert.ok(!codes(reports.tautology,path).includes('TEST_FOCUS_OR_SKIP'),id+' tautology is not a skip');
    assert.deepEqual(codes(reports.commented,path),['ASSERTION_COUNT_DECREASED'],id+' commented-out assertion control');
  }
  for(const report of Object.values(reports))assert.equal(report.verdict,'inconclusive');
});
test('unfilterable source is reported as unknown instead of silently trusted',t=>{
  const r=repository(t),c=controls.python;
  const base=r.save('base',{[c.path]:file(c)});
  const head=r.save('huge',{[c.path]:file(c,{extra:['# @pytest.mark.skip','X = "'+'x'.repeat(2*1024*1024)+'"']})});
  const report=plan({cwd:r.cwd,mode:'range',base,head});
  assert.ok(report.limitations.some(x=>/Python test source could not be lexically filtered/.test(x)));
  assert.deepEqual(codes(report,c.path),['TEST_FOCUS_OR_SKIP'],'falls back to the noisier line scan');
});
test('markers that live in comments or strings are still seen where the framework reads them there',t=>{
  const r=repository(t);
  const files={
    'order_test.go':['package orders',''],
    'cart_test.cpp':['#include <catch2/catch_test_macros.hpp>',''],
    't/ledger.sql':['create or replace package test_ledger as','  --%suite',''],
    'sync.bats':['#!/usr/bin/env bats','']
  };
  const added={
    'order_test.go':'//go:build ignore',
    'cart_test.cpp':'TEST_CASE("rounds half up", "[.][slow]") {}',
    't/ledger.sql':'  --%disabled',
    'sync.bats':'# bats test_tags=bats:focus'
  };
  const base=r.save('base',Object.fromEntries(Object.entries(files).map(([path,lines])=>[path,lines.join('\n')+'\n'])));
  const head=r.save('markers',Object.fromEntries(Object.entries(files).map(([path,lines])=>[path,[added[path],...lines].join('\n')+'\n'])));
  const report=plan({cwd:r.cwd,mode:'range',base,head});
  for(const path of Object.keys(files))assert.deepEqual(codes(report,path),['TEST_FOCUS_OR_SKIP'],path);
});
test('Rust unit tests inside a source file are inspected below #[cfg(test)] only',t=>{
  const r=repository(t);
  const source=(guard,attribute,check)=>['pub fn total(a: i32, b: i32) -> i32 {',guard,'    a + b','}','','#[cfg(test)]','mod tests {','    use super::*;','    #[test]',attribute,'    fn adds() {',check,'    }','}'].filter(x=>x!==null).join('\n')+'\n';
  const base=r.save('base',{'src/lib.rs':source('    assert!(a >= 0);',null,'        assert_eq!(total(1, 2), 3);')});
  const production=r.save('production only',{'src/lib.rs':source(null,null,'        assert_eq!(total(1, 2), 3);')});
  const ignored=r.save('ignored',{'src/lib.rs':source('    assert!(a >= 0);','    #[ignore]','        assert_eq!(total(1, 2), 3);')});
  const weakened=r.save('weakened',{'src/lib.rs':source('    assert!(a >= 0);',null,'        assert!(true);')});
  const removed=r.save('removed',{'src/lib.rs':'pub fn total(a: i32, b: i32) -> i32 {\n    assert!(a >= 0);\n    a + b\n}\n'});
  const run=head=>codes(plan({cwd:r.cwd,mode:'range',base,head}),'src/lib.rs');
  assert.deepEqual(run(production),[],'a production assertion is not a test assertion');
  assert.deepEqual(run(ignored),['TEST_FOCUS_OR_SKIP']);
  assert.deepEqual(run(weakened),['TAUTOLOGICAL_ASSERTION']);
  assert.deepEqual(run(removed),['ASSERTION_COUNT_DECREASED'],'deleting the test module removes its assertions');
  assert.equal(classifyPath('src/lib.rs').kind,'source');
});
test('lexical filter keeps positions and leaves unterminated literals visible',()=>{
  const python=maskFor('test_x.py'),shell=maskFor('x.bats'),rust=maskFor('x.rs');
  const source='a = "skip"  # skip\nb = 1\n';
  const masked=python(source);
  assert.equal(masked.length,source.length);assert.equal(masked.split('\n').length,source.split('\n').length);
  assert.equal(masked,'a = '+' '.repeat(14)+'\nb = 1\n');
  assert.equal(python('x = "open\nskip()\n'),'x = "open\nskip()\n','an unterminated string masks nothing after it');
  assert.equal(shell('n=$((1 << COUNT))\nskip\n'),'n=$((1 << COUNT))\nskip\n','a shift is not a here-document');
  assert.equal(shell('echo ${#items[@]} a#b\n'),'echo ${#items[@]} a#b\n');
  assert.equal(rust("let c = '\\''; let l: &'static str = \"x\";\n"),"let c =     ; let l: &'static str =    ;\n");
  const crafted=[['x.sh',Array.from({length:20000},(_,i)=>'cat <<T'+i).join('\n')],['x.swift','#"x\n'.repeat(200000)],['x.rs','r#"x\n'.repeat(200000)],['x.lua','[==[x\n'.repeat(200000)]];
  const started=Date.now();
  for(const [path,text] of crafted){
    const masked=maskFor(path)(text);
    assert.equal(masked.length,text.length,path+': length is kept');
    assert.equal(masked.split('\n').length,text.split('\n').length,path+': line numbers are kept');
  }
  assert.ok(Date.now()-started<20000,'unclosed openers must not make the filter quadratic');
  assert.equal(maskFor('App.test.tsx'),null,'JSX and TSX stay line-based');
  assert.equal(maskFor('notes.txt'),null);
});
test('test-file naming and test candidates follow each language convention',t=>{
  const tests=['src/test/java/OrderIT.java','app/src/androidTest/kotlin/Login.kt','Billing.Tests/InvoiceTests.cs','Tests/AppTests/RouteTests.swift','spec/models/order_spec.rb','test/order_test.exs',
    'tests/testthat/test-orders.R','integration_test/app_test.dart','t/t0001-init.sh','src/test/scala/OrderSuite.scala','unittests/parser_unittest.cc','conftest.py','tests/CartTest.php','spec/order_spec.lua','pkg/order_test.go','crates/core/tests/api.rs'];
  for(const path of tests)assert.ok(isTestPath(path),path);
  for(const path of ['src/main/java/Contest.java','lib/latest.rb','src/Manifest.kt','app/models/order.rb','src/protest.c','docs/guide.md'])assert.ok(!isTestPath(path),path);
  const r=repository(t);
  const base=r.save('base',{'src/OrderService.java':'class OrderService {}\n','src/OrderServiceTest.java':'class OrderServiceTest {}\n','lib/ledger.rb':'class Ledger; end\n','spec/ledger_spec.rb':'# spec\n','R/orders.R':'total <- function(a, b) a + b\n','tests/testthat/test-orders.R':'# tests\n'});
  const head=r.save('change',{'src/OrderService.java':'class OrderService { int n; }\n','lib/ledger.rb':'class Ledger; def x; end; end\n','R/orders.R':'total <- function(a, b) a - b\n'});
  const items=Object.fromEntries(plan({cwd:r.cwd,mode:'range',base,head}).items.map(x=>[x.path,x.testCandidates]));
  assert.deepEqual(items,{'R/orders.R':['tests/testthat/test-orders.R'],'lib/ledger.rb':['spec/ledger_spec.rb'],'src/OrderService.java':['src/OrderServiceTest.java']});
  for(const path of ['composer.lock','pubspec.yaml','mix.lock','App/App.csproj','build.sbt','lua/x-1.rockspec','go.work','uv.lock'])assert.equal(classifyPath(path).kind,'dependency',path);
});
test('runner configuration changes are flagged across ecosystems',t=>{
  const r=repository(t),paths=['phpunit.xml.dist','.rspec','test/test_helper.exs','tox.ini','dart_test.yaml','.busted','xunit.runner.json'];
  const base=r.save('base',Object.fromEntries(paths.map(path=>[path,'a\n'])));
  const head=r.save('change',Object.fromEntries(paths.map(path=>[path,'b\n'])));
  const report=plan({cwd:r.cwd,mode:'range',base,head});
  for(const path of paths)assert.ok(codes(report,path).includes('RUNNER_CONFIG_CHANGED'),path);
});
test('doctor finds build files for the listed languages without reading the working tree or running anything',t=>{
  const r=repository(t);
  const head=r.save('projects',{
    'py/pyproject.toml':'[project]\nname="x"\n','py/test_x.py':'import unittest\n',
    'pytest/setup.cfg':'[tool:pytest]\ntestpaths = tests\n','pytest/setup.py':'from setuptools import setup\n',
    'jvm/pom.xml':'<project/>\n','jvm/build.gradle.kts':'plugins {}\n','jvm/src/test/java/ATest.java':'class ATest {}\n',
    'net/App.sln':'\n','net/App.Tests/App.Tests.csproj':'<Project/>\n','net/App.Tests/UnitTests.cs':'class UnitTests {}\n',
    'native/CMakeLists.txt':'cmake_minimum_required(VERSION 3.20)\nproject(native C CXX)\nenable_testing()\nadd_subdirectory(src)\n','native/src/CMakeLists.txt':'add_library(core core.c)\n','native/src/core.c':'int x;\n','native/src/core.hpp':'int y;\n',
    'plain/CMakeLists.txt':'project(plain)\n',
    'php/composer.json':JSON.stringify({'require-dev':{'pestphp/pest':'^3.0'}}),'php/tests/ATest.php':'<?php\n',
    'phpunit/composer.json':JSON.stringify({require:{php:'^8.2'}}),
    'rb/Gemfile':'source "https://rubygems.org"\n','rb/.rspec':'--require spec_helper\n','rb/spec/a_spec.rb':'# spec\n',
    'rake/Rakefile':'task :test\n',
    'flutter/pubspec.yaml':'name: app\ndependencies:\n  flutter:\n    sdk: flutter\n','dart/pubspec.yaml':'name: lib\n','dart/test/a_test.dart':'void main() {}\n',
    'scala/build.sbt':'name := "x"\n','scala/src/test/scala/ASpec.scala':'class ASpec\n',
    'rpkg/DESCRIPTION':'Package: orders\nVersion: 0.1.0\n','notes/DESCRIPTION':'A folder of notes.\n','rpkg/tests/testthat/test-a.R':'# tests\n',
    'ex/mix.exs':'defmodule X.MixProject do\nend\n','ex/test/a_test.exs':'# test\n',
    'lua/x-1.0-1.rockspec':'package = "x"\n','lua/spec/a_spec.lua':'-- spec\n',
    'warehouse/dbt_project.yml':'name: x\n','warehouse/tests/a.sql':'select 1\n',
    'sh/.shellspec':'--require spec_helper\n','sh/tests/a.bats':'@test "a" { true; }\n','sh/tests/b.bats':'@test "b" { true; }\n',
    'swift/Package.swift':'// swift-tools-version:5.9\n','swift/Tests/ATests/ATests.swift':'import XCTest\n',
    'rs/Cargo.toml':'[package]\nname="x"\n','rs/src/lib.rs':'pub fn x() {}\n','go/go.mod':'module example.invalid/x\n','go/x_test.go':'package x\n',
    'web/package.json':JSON.stringify({scripts:{test:'node --test'}}),'web/a.test.ts':'test("a",()=>{});\n'
  });
  writeFileSync(join(r.cwd,'py/pyproject.toml'),'[tool.pytest.ini_options]\n');
  const report=discover({cwd:r.cwd,head});
  const found=Object.fromEntries(report.projects.map(p=>[p.directory+':'+p.kind,p]));
  const suggestion=key=>found[key]?.suggestion?.argv.join(' ');
  assert.deepEqual(Object.keys(found).sort(),['dart:dart','ex:elixir','flutter:dart','go:go','jvm:gradle','jvm:maven','lua:lua','native:cmake','net/App.Tests:dotnet','net:dotnet','php:php','phpunit:php','plain:cmake',
    'py:python','pytest:python','rake:ruby','rb:ruby','rpkg:r','rs:rust','scala:sbt','sh/tests:bats','sh:shellspec','swift:swift','warehouse:dbt','web:node']);
  assert.equal(found['py:python'].framework,'unittest','the committed manifest decides, not the dirty one');
  assert.equal(suggestion('py:python'),'python -m unittest discover');
  assert.equal(found['pytest:python'].framework,'pytest');assert.equal(found['pytest:python'].manifest,'pytest/setup.cfg');
  assert.equal(suggestion('php:php'),'vendor/bin/pest');assert.equal(found['phpunit:php'].state,'unknown');
  assert.equal(suggestion('rb:ruby'),'bundle exec rspec');assert.equal(suggestion('rake:ruby'),'bundle exec rake test');
  assert.equal(suggestion('flutter:dart'),'flutter test');assert.equal(suggestion('dart:dart'),'dart test');
  assert.equal(found['native:cmake'].state,'candidate');assert.equal(found['plain:cmake'].state,'unknown');
  assert.deepEqual(found['jvm:maven'].languages,['java','kotlin','scala']);assert.deepEqual(found['native:cmake'].languages,['c','cpp']);
  assert.equal(found['sh/tests:bats'].manifest,'sh/tests/a.bats');
  const counted=Object.fromEntries(report.languages.map(x=>[x.id,[x.files,x.testFiles]]));
  assert.deepEqual(counted,{python:[2,1],typescript:[1,1],java:[1,1],csharp:[1,1],cpp:[1,0],c:[1,0],go:[1,1],rust:[1,0],php:[1,1],swift:[2,1],kotlin:[1,0],ruby:[1,1],dart:[1,1],sql:[1,1],shell:[2,2],scala:[1,1],r:[1,1],elixir:[2,1],lua:[1,1]});
  assert.match(formatDiscovery(report),/Languages found \(19 of the 20/);
  assert.equal(report.verdict,'inconclusive');
});
test('test-run selects only validated runners and never executes other stacks',t=>{
  const r=repository(t);
  const base=r.save('rust only',{'Cargo.toml':'[package]\nname="x"\n','src/lib.rs':'pub fn x() {}\n'});
  const report=testRun({cwd:r.cwd,base,trustProject:true});
  assert.equal(report.execution,null);assert.equal(report.verdict,'inconclusive');
  assert.match(report.limitations[0],/Node or Go/);
  const cli=fileURLToPath(new URL('../bin/lumi-verify.mjs',import.meta.url));
  assert.throws(()=>execFileSync(process.execPath,[cli,'test-run','--base',base,'--runner','cargo','--trust-project'],{cwd:r.cwd,stdio:'pipe'}),/Select node or go/);
  assert.throws(()=>testRun({cwd:r.cwd,base}),/trust-project/);
});
test('languages command and README state the same tiers',()=>{
  const cli=fileURLToPath(new URL('../bin/lumi-verify.mjs',import.meta.url));
  const listed=JSON.parse(execFileSync(process.execPath,[cli,'languages','--json'],{encoding:'utf8'}));
  assert.deepEqual(listed.languages,languageMatrix());
  assert.equal(listed.languages.filter(x=>x.execution).map(x=>x.id).join(),'javascript,go');
  const readme=readFileSync(new URL('../README.md',import.meta.url),'utf8');
  for(const x of languageMatrix()){
    const row='| '+x.name+' | Yes'+(x.inlineTests?', including tests inside source files':'')+' | '+(x.execution??'Not yet')+' | '+(x.advanced??'Not yet')+' |';
    assert.ok(readme.includes(row),'README language table row: '+row);
  }
  assert.match(execFileSync(process.execPath,[cli,'languages'],{encoding:'utf8'}),/Lua \(\.lua\)/);
});
