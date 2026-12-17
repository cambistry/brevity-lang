---
created: 2026-12-17
commit: https://github.com/cambistry/brevity-lang/commit/d3d4e7588ae800b74770c857fe7ace99e48a51c6
---
# correct code documentation

Update both test file comments and the accompanying md docs to reflect the current state of the language.

Currently being worked on by OpenClaw (Kolea).

## Done

A syntax pass over the comments in every `__tests__` directory, their md docs, and the top-level docs (README, LANGUAGE_OVERVIEW, LANGUAGE_FEATURES, USAGE, docs/). Branch `t/correct-code-documentation`, 19 WIP commits.

- Retired forms gone from comments and docs: `<HTML: (…)>` and header DI (`"Remote": Remote`, `*( "/path": … )`), `#new`, `set@`/`subscribe@`, `end@add` (now `end @add`), `op: [[…], "name"]` (now call objects), the `=` … `=` lineal form, constructors and lambdas without `->`. Addresses are colon tokens (`:val`, `HTML:div:1`, `./svc:s`); protected wire labels `~a`.
- CAM and Opre in prose are Plover. The `opre` tool, its paths and the `cam:` capture key are left for the code rename.
- Test titles that stated old syntax are updated (`sends #new` → `sends $new`). No test logic changed, except host replies: `/` addresses (`#<Thing/1>`, `Svc/7`, `WebView/1`) are now the colon form the runtime mints (`#<./thing:1>`, `./svc:7`, `WebView:1`), in 10 files.
- Single-expression lambdas unbraced where that parses and keeps the meaning.
- Left for a later pass: `docs/self-sends-implementation.md` describes an old `#selfSend` signature and `fr: "__self"` beyond syntax.
- Filed: `erlang-a-new-carrying-non-ascii-text-arrives-mangled` (Inbox), `compile-errors-still-send-dependencies-to-the-header` (Inbox), `a-file-level-destructure-of-a-tuple-local-asks-a-type-for-a-hidden-name` (Exterminate).

### Probed

| shape | main | branch |
|---|---|---|
| ```brevity blocks in md (192), compiled by the js front end (extract + compile, own harness, not jest) | 100 fail | 58 fail, each checked: fragments using names defined elsewhere, deliberate error examples, or needing a remote document |
| changed .js test files, `node --check`, line counts against main | — | all pass; counts differ only where a comment was rewritten |
| the 9 test files with converted host replies, js | — | 261/261 pass |
| the 78 changed test files on js, erlang, rust, dom, browser (one run, 2026-12-17) | — | 263/264 suites, 7,089/7,092 tests pass. The 3 failures are `core_types/grapheme_text` on erlang, which fail the same on main (filed: `erlang-a-new-carrying-non-ascii-text-arrives-mangled`) |
| readying (`review.mjs`) | — | run with `--test true`, by the user's decision: no test rerun |

Not probed: doc snippets compiled for erlang or rust (docs only, no codegen change); comment prose isn't executable.
