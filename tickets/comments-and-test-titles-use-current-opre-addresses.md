---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/f4f7f9a50c24c1e35cdf063e6900a2048caddac5
---
# Comments and test titles should write addresses and ops in current Opre

Found 2026-12-01 in review. No behaviour is wrong: the code builds and parses colon-delimited
addresses (`#<:@N>`, `src/codegen/lambda_numbers.js`; `bv_opre_split` on rust), and tests assert
them (`children: ['#<:~Box:1:@0>']`). These comments and test titles still use retired forms
(`notes/at-sigil-internal-and-quoted-names-2026-11-12.md`, `opre-colon-separator-2026-11-14.md`):

| Where | Retired form |
|---|---|
| `__tests__/browser/factory_end_to_end.dom.test.js:9-13, 57-58` | `<<@0>>` → `<</factory @0>>` → `<</factory>> @0` |
| same file, a test title | `set@content on Factory…` (`$set` to `content`) |
| `src/codegen/browser/runtime.js:725` | `to: '#<<addr>>'` |
| `src/codegen/rust/expressions.js:592, 910, 1148` | `#<. @N>` |
| `src/codegen/erlang/expressions.js:160` | `#<. @N>` |
| `src/codegen/javascript/classes.js:1243` | `#<. @N>` |
| `src/codegen/rust/program.js:2206` (`bv_sel`'s comment) | `"#<x p>"`, `"#<. @0>"` |
| `__tests__/types/scalar_actorization.test.js:52, 98, 132`, `type_actorization.test.js:52` | titles `subscribe@get re-emits…` (`$sub` on `get`) |

Want: each in the current form: `#<:@N>`, `#<factory:@0>` (or the script's address as
`the-browser-addresses-a-script-by-its-path-without-extension` leaves it), `$set` / `$sub` with
the target in `to`. Describe what the wire carries today, checked against the test's actual
messages, not the April phase plan.

Out of scope:

- `set@val`, `new@Box`, `subscribe@…` as the compiler's internal arm names (`wire_labels.js`,
  `public_classes.js`, the `_isPublic` checks, `effects.js`): mapped to `$set` / `$new` before
  the wire, so internal vocabulary, not Opre. A rename is its own cleanup.
- Dated notes and finished tickets (`notes/html-deferred-2026-04-26.md`): history.

Done when a grep for `<<@`, `#<<`, `#<. ` and `@get re-emits` finds none of these, and the
touched test files pass (js; dom for the browser file).
