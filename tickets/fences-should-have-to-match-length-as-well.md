---
created: 2026-12-17
commit: https://github.com/cambistry/brevity-lang/compare/main...t/fences-should-have-to-match-length-as-well
---
# === fences should have to match length as well

It's just weird not to be consistent with dash fences.

And means a run of equal signs is quotable without escaping.

## Done

- src/lexer.js `closes`: a fence closes on one of its kind and exactly its opener's length, `-`
  and `=` alike, for fenced text and block comments.
- Tests: `syntax/comments.test.js` ("closes only on an = fence of exactly its length", holding
  shorter and longer ones); `core_types/fenced_text.test.js` (`@live` closes on its own length; a
  new `@equalsLines` holds `===` and `=====` in a `====` fence, replying `"===\n====="`). Green
  on js, erlang, rust and browser; the js project green (388 suites). Every `.bv` in the repo
  lexes as before.
- Docs: `__tests__/core_types/index.md` and `__tests__/syntax/index.md` state one rule for both
  kinds; the syntax index's example closed `===` on `==========`, respelled.
- notes/fences-close-on-their-own-length-2026-12-20.md, superseding the 2026-12-02 note's
  "Exact length for `-` only".

### Probed

Compiled on js, `main` (89d550377) and the branch.

| shape | `main` | branch |
|---|---|---|
| `===` text closed by `===` | ok | ok |
| `===` text closed by `=====` | ok | unclosed fenced text, naming the `===` on its line |
| `===` text holding a `=====` line | unclosed (the `=====` closed it) | ok, the line is text |
| `===` comment closed by `=====` | ok | unclosed block comment |
| `=====` comment holding `===` | unclosed | ok |

Not probed: an `=` fence inside brackets after an operator (the same `closes`, reached by
`fencedText`).
