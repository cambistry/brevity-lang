---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-rest-param-replied-whole
---
# A rest param replied whole

Follow-up of `a-checked-in-matrix-of-reply-shapes-compiled-on-every-target` (2026-12-09, its
post-merge review). Broken there before it, too.

```
@whole = (...xs) -> { return xs }
```

sent `[[5, 'x'], 'whole']`, on `main` (0488280b), the same with `...args`:
- js: replies the runtime's own object, `[{ positional: [...], named: {}, positional_types: null,
  named_types: null }]`.
- erlang: doesn't build, `Xs` unbound (a rest param is held as `{Xs_pos, Xs_named}`).
- rust: replies empty arrays.

`return ...xs` (the spread, `core_types/structure.test.js`) forwards the args and works.

## Decision (2026-12-09, a default the language settles)

`return xs` replies the args as its values (`re: [5, 'x']`, tagged as they came). A rest param is
the args as a tuple (notes/tuple-is-a-form-2026-12-07.md), and a tuple replied bare is the reply's
values on every target today (`b = (1, x: 2); return b` replies `[1, { x: 2 }]`), as the spread
`return ...xs` is and as a call's reply passes on (notes/every-name-is-typed-2026-12-08.md).

## Done

On `t/a-rest-param-replied-whole`.

- `lowerRestReplies` (src/rest_replies.js, run in validate before `lowerBareCalls`): a `return`
  of the rest param alone, anywhere in its function's body but a nested function, and the
  body's value when it's the rest param, become its spread, `return ...xs`, which every target
  replies as the args as they came.
- A spread returned from a guard (`if … { return ...xs }`, written or so lowered) carries its
  values' own tags: js wrote it with a tag it couldn't make (`genBranchReturn`: an internal
  error), erlang with none (`makeErlDispatchRet`, `bv_splat_ty_` now).
- Tests on every target, `functions/reply_untyped_names.test.js` ("a reply of a rest param's
  element", "replied whole"): by return, as the value, from a guard, named args, from a private
  function and a class's function.
- Filed (To Do): `a-private-function-s-rest-param-refuses-named-args` (a call's arity check counts
  a rest as positional only), `a-rest-param-after-another-param` (js errors; erlang and rust
  hold the args whole).

### Probed

| Shapes | Target | `main` | Branch |
|---|---|---|---|
| `return xs` (handler) | js / erlang / rust | the runtime's object / doesn't build / `[[], []]` | `[5, 'x']`, tagged as sent |
| `xs` as the value, named args among them | js, erlang, rust | as above | replies them |
| `if on { return xs }` | js / erlang | internal error / replies untagged (a written `return ...xs` too) | replies, tagged |
| from a private function, a class's function | js, erlang, rust | as above | replies |

Not probed: a rest param of a lambda replied whole (`w = (...a) -> a`): rust builds no lambda's
rest (`rust-a-lambda-s-own-rest-param-doesn-t-build`, Queued).
