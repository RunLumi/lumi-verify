# Language support

Lumi Verify covers 20 languages in three tiers. The [README table](../README.md#language-support) states the tier each language has reached. `lumi-verify languages` prints the same table from the [registry](../src/languages.mjs), and the test suite fails if the two disagree.

| Tier | Commands | What it does | Runs project code |
| --- | --- | --- | --- |
| 1 · discovery and diff integrity | `doctor`, `review`, `pr-report`, the GitHub Action | Finds build and test files. Flags deleted test files, new skip or focus markers, tautologies and fewer assertion-like lines. | No |
| 2 · native test run | `test-run --trust-project` | Runs the language's own test runner on a clean revision and reads structured counts. | Yes, with explicit trust |
| 3 · replay and mutation | `behavior`, `mutate` | Replays removed tests and checks whether the suite catches injected faults. | Yes, with explicit trust |

A language moves up one tier at a time. A tier is claimed only after real positive, negative and unknown controls pass in CI.

## Tier 1: what is recognized

All 20 languages have Tier 1. Every signal is a heuristic for a reviewer. It is not proof that a test ran, and a quiet report does not mean the tests are sound.

### Build files (`doctor`)

`doctor` reads committed files only. It suggests a command; it never runs one.

| Build file | Reported kind | Languages | Suggested command |
| --- | --- | --- | --- |
| `package.json` | `node` | JavaScript, TypeScript | `npm test`, when the manifest has a real test script |
| `pyproject.toml`, `pytest.ini`, `setup.cfg`, `setup.py`, `tox.ini` | `python` | Python | `python -m pytest` when the project configures or names pytest or has a `conftest.py`; otherwise `python -m unittest discover` |
| `go.mod` | `go` | Go | `go test ./...` |
| `Cargo.toml` | `rust` | Rust | `cargo test --locked` |
| `pom.xml` | `maven` | Java, Kotlin, Scala | `mvn test` |
| `build.gradle`, `build.gradle.kts` | `gradle` | Java, Kotlin, Scala | `gradle test` |
| `build.sbt` | `sbt` | Scala | `sbt test` |
| `*.sln`, `*.slnx`, `*.csproj` | `dotnet` | C# | `dotnet test` |
| `CMakeLists.txt` that calls `project()` | `cmake` | C, C++ | `ctest --test-dir build --output-on-failure`, when the file enables testing |
| `meson.build` that calls `project()` | `meson` | C, C++ | `meson test -C build` |
| `composer.json`, `phpunit.xml`, `phpunit.xml.dist` | `php` | PHP | `vendor/bin/pest` or `vendor/bin/phpunit`, when one is a dependency or configured |
| `Package.swift` | `swift` | Swift | `swift test` |
| `Gemfile`, `Rakefile`, `*.gemspec` | `ruby` | Ruby | `bundle exec rspec` when `.rspec` or `spec/` exists; otherwise `bundle exec rake test` |
| `pubspec.yaml` | `dart` | Dart | `flutter test` for Flutter packages; otherwise `dart test` |
| `DESCRIPTION` with a `Package:` field | `r` | R | `Rscript -e devtools::test()` |
| `mix.exs` | `elixir` | Elixir | `mix test` |
| `*.rockspec`, `.busted` | `lua` | Lua | `busted` |
| `dbt_project.yml` | `dbt` | SQL | `dbt test` (needs a warehouse; not an offline check) |
| `.shellspec` | `shellspec` | Shell | `shellspec` |
| a folder with `*.bats` files | `bats` | Shell | `bats .` |

`doctor` also lists each language it found with file and test-file counts. The counts come from file extensions and names. Tests written inside source files are not counted.

### Test files

A path is a test file when it sits under `test/`, `tests/`, `__tests__/`, `spec/`, `specs/` or `integration-tests/`, when its name ends in `.test.*`, `.spec.*`, `_test.*` or `_spec.*`, or when it matches its language's own convention:

| Language | Also treated as tests |
| --- | --- |
| Python | `test_*.py`, `conftest.py` |
| Java | `src/test/`, `src/androidTest/`, `*Test.java`, `*Tests.java`, `*IT.java`, `*TestCase.java`, `*Spec.java`, `Test*.java` |
| Kotlin | `src/test/`, `src/*Test/`, `*Test.kt`, `*Tests.kt`, `*Spec.kt`, `*IT.kt` |
| Scala | `src/test/`, `src/it/`, `*Spec.scala`, `*Suite.scala`, `*Test.scala`, `*Props.scala` |
| C# | folders ending in `Test`, `Tests` or `Specs`; `*Tests.cs`, `*Test.cs`, `*Spec.cs`, `*Fixture.cs` |
| C, C++ | `unittests/`, `test_*.c`, `*_test.cpp`, `*_unittest.cc`, `*Test.cpp` and the header forms |
| Go | `*_test.go` |
| Rust | `tests.rs`, `*_tests.rs`, and the part of any `.rs` file below `#[cfg(test)]` |
| PHP | `*Test.php`, `*Cest.php`, `*.phpt` |
| Swift | folders ending in `Tests`; `*Tests.swift`, `*Spec.swift` |
| Ruby | `test_*.rb` |
| Dart | `integration_test/`, `test_driver/` |
| SQL | `t/*.sql`, `test_*.sql` |
| Shell | `*.bats`, `test_*.sh`, `test-*.sh`, `t/*.sh` |
| R | `test-*.R`, `test_*.R`, `inst/tinytest/` |
| Lua | `test_*.lua` |

Elixir, JavaScript and TypeScript use the shared rules only.

### Skip, focus and expected-failure markers

A new marker on an added line raises `TEST_FOCUS_OR_SKIP`. Removing as many as you add raises nothing.

| Language | Markers |
| --- | --- |
| JavaScript, TypeScript | `it.skip`, `test.only`, `describe.todo` and the same on `suite` |
| Python | `pytest.mark.skip`, `skipif`, `xfail`; `pytest.skip()`, `pytest.importorskip()`; `@unittest.skip*`, `@expectedFailure`, `self.skipTest()`, `raise SkipTest`, `__test__ = False` |
| Java, Kotlin | `@Disabled*`, `@Ignore`, `enabled = false`, JUnit assumptions; Kotest `xit`, `xtest`, `xdescribe` and similar |
| Scala | `ignore`, `pending`, `pendingUntilFixed`, `@Ignore`, `cancel()`, `assume()`; munit `.ignore`, `.only`, `.fail`, `.flaky`; specs2 `skipped` |
| C# | `Skip = ...`, `[Ignore]`, `[Explicit]`, `Assert.Ignore()`, `Assert.Inconclusive()`, `Skip.If()` |
| C, C++ | GoogleTest `DISABLED_`, `GTEST_SKIP()`; Catch2 `SKIP()` and the `[.]`, `[!hide]`, `[!shouldfail]`, `[!mayfail]` tags; doctest `skip`, `may_fail`, `should_fail`; Boost `disabled()`; Unity `TEST_IGNORE`; CppUTest `IGNORE_TEST`; Criterion `.disabled`, `cr_skip`; cmocka `skip()`; `#if 0` |
| Go | `t.Skip`, `t.Skipf`, `t.SkipNow`; Ginkgo `XIt`, `PIt`, `FIt`, `Skip()`, `Pending`, `Focus`; a `//go:build ignore` line |
| Rust | `#[ignore]`, `cfg_attr(..., ignore)`, `#[cfg(any())]`, `#[cfg(false)]` |
| PHP | `markTestSkipped()`, `markTestIncomplete()`; Pest `->skip()`, `->todo()`, `->only()` |
| Swift | `XCTSkip`, `XCTSkipIf`, `XCTSkipUnless`, `XCTExpectFailure`; Swift Testing `.disabled()`, `.enabled(if:)`, `withKnownIssue`; Quick `xit`, `fit`, `pending` |
| Ruby | `xit`, `xdescribe`, `fit`, `fdescribe` and similar; `skip`, `pending`; `skip:`, `:skip`, `focus: true`, `:focus`; test-unit `omit` |
| Dart | `skip:` (unless `false` or `null`), `@Skip`, `solo: true`, `markTestSkipped()` |
| SQL | pgTAP `skip()`, `todo()`, `todo_start()`; utPLSQL `--%disabled`; dbt `enabled = false` |
| Shell | Bats `skip` and the `bats:focus` tag; shUnit2 `startSkipping`; ShellSpec `Skip`, `Pending`, `Todo`, `xIt`, `fIt`; sharness `test_expect_failure`, `skip_all=` |
| R | `skip()` and every `skip_*()`; tinytest `exit_file()`, `exit_if_not()` |
| Elixir | `@tag :skip`, `@tag skip: ...`, `@moduletag :skip`, `@describetag :skip`, also `:pending`, `:wip`, `:todo`; `ExUnit.configure(exclude: ...)` |
| Lua | busted `pending`, `xit`, `xdescribe`; LuaUnit `skip()`, `skipIf()` |

### Tautologies and assertion counts

`TAUTOLOGICAL_ASSERTION` fires on an added assertion that cannot fail, such as `assert True`, `assertTrue(true)`, `EXPECT_TRUE(true)`, `assert!(true)`, `expect_true(TRUE)`, `[ 1 -eq 1 ]`, or an equality check whose two sides are the same name or number.

`ASSERTION_COUNT_DECREASED` fires when a change removes more assertion-like lines than it adds. Each language counts its common forms: `assert` statements, xUnit `assert*` calls, `expect` chains, `should` matchers, Rust `assert!` macros, Go `t.Error` and `t.Fatal` calls, pgTAP functions, and shell `[ ... ]` tests. A count is per line, so one long chain counts once.

### Comments and strings

Before matching, Lumi blanks comments and string literals, so `// @Disabled`, `"t.Skip()"` and a commented-out assertion do not count as code. Column and line numbers are kept. This covers line and block comments (nested where the language nests them), ordinary, triple-quoted and raw strings, character literals, and here-documents in Shell, PHP and Ruby. JavaScript and TypeScript use a fuller lexer that also handles regular expressions and template literals.

Four markers are read from comments or strings on purpose, because the framework reads them there: Catch2 tags, utPLSQL `--%disabled`, Go build constraints and the Bats `bats:focus` tag.

### Known limits

- This is a lexical filter, not a parser. A literal that cannot be closed stays visible as code, which can add a false signal but cannot hide one on that line. A misread quote can hide a marker on a later line of the same multi-line string; Shell, PHP and Rust allow such strings.
- Regular-expression literals in Ruby, sigils in Elixir, `%q` strings in Ruby and raw strings in R and Dart are not parsed.
- JSX, TSX and unlisted languages are scanned line by line without filtering.
- Files over 2 MiB are not filtered. The report says so and falls back to the noisier line scan. Only the first 10,000 characters of a line are checked.
- Rust is the only language whose in-source tests are inspected. Python doctests, and tests inside source files in other languages, are not.
- Bats and other shell tests fail on any non-zero command. Only explicit checks such as `[ ... ]` and `assert_*` are counted.
- A skip hidden behind a helper, a custom annotation, a build profile or a CI filter is not seen.

## Tier 2: native test run

`test-run` needs `--trust-project`, an exact clean head and a unique supported project. It never installs dependencies.

| Runner | Selected by | Command | Structured evidence |
| --- | --- | --- | --- |
| Node | `--runner node` | `node --test --test-reporter=tap`, only when the test script is exactly `node --test` with no pre or post hooks | TAP summary counts |
| Go | `--runner go` | `go test -json -count=1 ./...` with the module proxy and toolchain downloads off | JSON events |

For every other stack `test-run` runs nothing and reports `inconclusive`. Python is next: its `unittest` and `pytest` adapter waits for a hosted job on Linux, macOS and Windows before it is claimed here.

A pass means the runner reported passing tests on that revision. It does not mean the tests are complete or meaningful. The run is not a sandbox: code you allow with `--trust-project` runs with your permissions and could misreport its own result. For any other stack, put the project's own test command in a reviewed [`gate` or `check` policy](../README.md#one-gate-for-all-required-checks).

## Tier 3: replay and mutation

Only JavaScript and TypeScript have replay and mutation today, and both are experimental. See [behavioral replay](../README.md#replay-removed-tests) and [mutation testing](auto-mutation.md).

## Adding a language or a tier

1. Change one language and one tier per pull request.
2. Tier 1: add the entry to [`src/languages.mjs`](../src/languages.mjs) and a fixture to [`test/languages.test.mjs`](../test/languages.test.mjs). The fixture needs a real marker that must be flagged and the same text in comments and strings that must not.
3. Tier 2: add a thin adapter over the real runner. It must work offline, download nothing, leave the checkout clean and read structured counts. Add an integration smoke test with a pass, a regression, a skip, a setup error and a zero-test run, and a CI job that runs it against a pinned runner version.
4. Tier 3: wrap a mature engine. Do not build a new one.
5. Set `execution` or `advanced` in the registry only after those controls pass in CI, and update the README table in the same change.
