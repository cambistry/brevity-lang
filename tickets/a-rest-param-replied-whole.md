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

## Sent back from review (2026-12-09)

The branch rewrites the input, not the general path (memory/compiler.md): `src/rest_replies.js`
turns `return xs` and a tail `xs` into `return ...xs`, but a rest param read as a value is still
held wrongly, so each other use of it stays broken. Probed by building and sending
`[[5, 'x'], <op>]` (`ty: [['Integer', 'Text']]`) on `main` (8f20e393) and the branch (27204579):

```brevity
@bound = (...xs) -> {
  v = xs
  return v
}
@withOther = (...xs) -> { return xs, 1 }
@namedField = (...xs) -> { return k: xs }
@parens = (...xs) -> { return (xs) }
@lam = {
  w = (...a) -> a
  return w(3, "q")
}
@lamBraced = {
  w = (...a) -> { return a }
  return w(4, "r")
}
```

| Shape | js | erlang | rust |
|---|---|---|---|
| `bound` | runtime object (`{ positional, named, … }`), both | `Xs` unbound, both | `[5, 'x']` tagged `['%t', 'List', …]`, both |
| `withOther` | runtime object, `1`, both | `Xs` unbound, both | `[[5, 'x'], 1]`, both |
| `namedField` | `[{ k: [5, 'x'] }]`, both | `Xs` unbound, both | `[{ k: [5, 'x'] }]`, both |
| `parens` | `main` runtime object; branch `[5, 'x']` | `main` unbound; branch `[5, 'x']` | `[5, 'x']`, both |
| `lam` (expression body) | runtime object, both | `A` unbound, both | not run (`rust-a-lambda-s-own-rest-param-doesn-t-build`) |
| `lamBraced` | `main` runtime object; branch `[4, 'r']` | `main` unbound; branch `[4, 'r']` | not run |

None is a regression, but all are this ticket's defect: js holds a rest param as its runtime
object, erlang binds no variable for it (`{Xs_pos, Xs_named}` only), rust tags it as a List. The
rewrite also misses an expression-bodied lambda (its value is `expr`, not `body`), so the braced
and unbraced forms of one lambda now reply differently.

Before readying again:
1. A rest param read as a value is its args' tuple on every target: on js not the runtime object,
   on erlang a variable bound from `{Xs_pos, Xs_named}`, on rust tagged as the tuple, not a List.
2. `return xs` then follows from it: drop `src/rest_replies.js` unless it still earns its place.
3. Runtime tests on every target for the shapes above, and a rest param passed whole to another
   function (`f(xs)`, not spread; not probed).
4. `return k: xs` (a tuple in a named field) isn't settled by the decision above: ask the user
   what it replies, or file it.

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `a rest param`
- `a rest param in parens`
- `a call of a lambda replying its rest param`
- `a call of a braced lambda replying its rest param`
- `program: a rest param bound, then replied`
