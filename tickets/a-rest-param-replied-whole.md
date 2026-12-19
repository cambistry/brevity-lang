---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/commit/d48e534489e1deb46376a3c526e1673a79d2dced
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

On `t/a-rest-param-replied-whole`, reset to `main` (2bfac507) and done again as the send-back
asked: the rest param held as its args' tuple on every target, not `return xs` rewritten.
`src/rest_replies.js` is gone with the old branch; js on `main` already replied the tuple.

- Erlang: a rest param's name is bound, its args' tuple held as one is (`Xs = {Pos, Named}`,
  `erlRestBind`, used by every place that binds one: a handler's, an overload's, a private
  function's). A call replying a Tuple, as a reply's value or one of its values, gives that Tuple
  (`bv_object_pack`), not one value (`genReturnValue`, `genReplyFieldVal`).
- Rust: a bind of a name holding a Tuple holds it as a Tuple (`BvObject`), not a `Value`. A reply
  of one local holding a Tuple replies its values, tagged by them (`soleTupleName`: `bv_val` and
  `BvObject::splat_ty`), where it replied one slot holding the Tuple, which an in-process caller
  re-tagged as a List. A call replying a Tuple, as one of a reply's values, gives that Tuple
  (`rustOneOf`), not `.one()`.
- Front end: a function replying one Tuple has no reply shape known (`returnShapes`: opaque, as
  a spread of one is), so a caller doesn't read its reply as one value.
- Question 4 of the send-back (`return k: xs`) is settled by the reply-shape matrix ("a rest
  param": "its named form holds it, `{ k: [5, 'x'] }`"); every target replies that.
- Tests on every target, `functions/rest_param_whole.test.js`: replied whole, bound, beside
  another value, in a named field, in parens, from a guard, a private function's (its call
  replied, and beside another value), a class's function's, and passed whole to another function.
- A lambda's own rest param replied whole on rust is `rust-a-lambda-s-own-rest-param-doesn-t-build`'s
  (Queued, next): its "Also wanted" names the two shapes and their matrix rows.
- A rest after another param (`(on Boolean, ...xs)`, erlang and rust `unhandled`) is
  `a-rest-param-after-another-param` (To Do), filed before.

### Probed

Sent `[5, 'x']` (`ty: ['Integer', 'Text']`) unless said; js, erlang, rust built and run, `main`
(2bfac507) beside the branch (cba46060).

| Shape | js, `main` and branch | erlang `main` | rust `main` | erlang, rust branch |
|---|---|---|---|---|
| `return xs` | `[5, 'x']`, tagged as sent | doesn't build (`Xs` unbound; the whole script) | doesn't build (`v: Value = xs`) | as js |
| `v = xs` then `return v` | the same | the same | the same | as js |
| `return xs, 1` | `[[5, 'x'], 1]` | the same | the same | as js |
| `return k: xs` | `{ k: [5, 'x'] }` | the same | the same | as js |
| `-> xs` (expression body), named args among them | `[5, { k: true }]` | the same | the same | as js |
| `if on { return xs }` | `[5, 'x']` | the same | the same | as js |
| `firstOf(xs)` (passed whole) | `[5, 'x']` | the same | the same | as js |
| a private function's, `allOf(x, "y")` replied; beside `1` | `[5, 'y']`; `[[5, 'y'], 1]` | the same | the same | as js |
| a class's function's, `Bx().all(1, "z")` | `[1, 'z']` | the same | the same | as js (rust first tagged it a List) |
| `w = (...a) -> a`, `w(3, "q")` | `[3, 'q']` | the same | the same | erlang as js; rust `re: 3` (next ticket's) |
| reply-shape matrix (4617 rows) | 4407 pass, both | 4128 | 3489 | erlang 4198, rust 3522, at 743fc057 (before the rust reply and `returnShapes` changes); no row worse (one erlang build timeout, the shape run again green). Not run again at the head: the full suite compiles it |

"The same" in a `main` column: that target's `main` doesn't build the script at all.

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
