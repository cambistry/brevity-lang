---
created: 2026-12-29
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-call-s-reply-doesn-t-give-its-type-everywhere-it-s-read
---
# Fix: a call's reply doesn't give its type everywhere it's read

A call's reply is its type wherever the call or its bind is read (notes/every-name-is-typed-2026-12-08.md).
The typer misses four places.

Problem: the call is typed `Anything`, so what's wrong with it compiles.

```brevity
Counter = (n Integer) -> *{ @get = () -> value: n }
mk = () -> Counter(10)
fb = mk()
fc = Counter(3)
@made = { :value Text = fb.get(); return value }     \ compiles; fc's is refused, "it can return Integer there"
@alone = { fb.get() }                                \ compiles; fc's is refused, its reply standing without '...'
```

Problem: each of these is refused, and should compile.

```brevity
sq = (x Integer) -> x * x
r = sq(1)
@arith = { return r + 1 }        \ "Reply/return expression requires a type annotation"; fine off a local r

n *Integer = 0
each. = (k Integer) -> {
  if (k > 0) {
    n <- n + k
    each(k - 1)...               \ "No type for this Identifier": a silent function firing itself
  }
}

\ in __tests__/classes/layers_remote.test.js's child, U's parent T from `use`, its document typing `n`
@param = { u = @U(5); x = u.n(); return x }     \ "'x' needs a type"; `x Integer = u.n()` compiles
```

## Expect

1. **A file-level name bound to an instance a function makes** has its calls typed by their replies, as a
   local's and a construction's are. `fieldsOf` (src/call_types.js) gives no forward fields for a lone
   `Anything` because of this gap (`@fileNamed`, `__tests__/types/value_types.test.js`): once typed, that
   exclusion goes.
2. **A file-level bind of a call** is typed where arithmetic reads it (`checkReplyAnnotations`,
   src/validate.js, finds `expr.ty` undefined).
3. **A class's call answered by its remote parent** carries its document's reply type to an untyped bind.
4. **A silent function may fire itself.** Its own type is likely unsettled while its body is typed.

Tests: a `front` test of each type, file-level and local alike for 1; a runtime test of 2
(beside `__tests__/operators/file_level_rebind.test.js`) and 4 on every target.

## Merged from

- `a-file-level-instance-made-by-a-function-types-its-calls-anything`
- `a-file-level-call-bind-read-in-arithmetic-is-untyped`
- `a-remote-class-s-param-read-gives-no-type-to-an-untyped-bind`
- `a-silent-function-firing-itself-has-no-type`

Each holds its own history, probes and send-backs. What is listed above was rechecked on `main`
(22b94877c, 2026-12-29).

## Done

On `t/every-name-and-call-has-its-type` (the parent's branch), commit "A call's reply gives its type everywhere it's read".

1. A file-level bind of a call to a function, not a type (`fb = mk()`, `r = sq(1)`), declared its cell
   `Anything` as if written (src/parser.js, the `typeFromCallee` settle). Its type is unknown there, as a
   bind of no call's is, so the typer takes it from the value (`typeUnknown`). This fixes 1 and 2 at once.
   `@fileNamed` (`__tests__/types/value_types.test.js`) spreads its named reply (`...fb.get()`), as a
   local's must. `fieldsOf`'s exclusion of a lone `Anything` (src/call_types.js) stays, against Expect 1:
   it isn't the gap's. A reply forwarded whole whose type is `Anything` keeps the tag it came with (`:P`,
   a term's); given forward fields, rust tags it again by its value's shape (`{ k: 'Integer' }`), red in
   `__tests__/types/reply_rendering.test.js` and `term_value_replies.test.js`.
2. 3: a remote parent's published param stub (src/singleton_classes.js `addRemoteParents`) replied no type;
   it replies its field's.
3. 4: `fnReply` (src/typing.js) gives a silent function's reply, nothing, while it's walked, so a call of
   it in its own body is typed: at file level, a class's, a public one, and one bound in a body.

Tests: `__tests__/front/types/call_reply_types.front.test.js` (1 file-level and local, 2, 3, 4, and 1's two
refusals); `__tests__/operators/file_level_call_bind.test.js` (2) and two steps in
`__tests__/functions/silent_dot.test.js` (4, file level and in a body), on every target.

### Probed

Compiled on js, erlang and rust (same result on all three, but where a cell says so); run on js and erlang.
`main` is fa0ef06b6.

| Shape | `main` | branch |
|---|---|---|
| 1 file-level `fb = mk()`, `x = fb.get()` untyped / typed | 10 / 10 | 10 / 10 |
| 1 `...fb.named()` | `{ value: 10 }` | `{ value: 10 }` |
| 1 `:value Text = fb.named()` | compiles, fails at runtime (`as Text: got Integer`) | refused: "it can return Integer there" |
| 1 `fb.named()` standing alone | compiles, replies `{ value: 10 }` | refused: placed by `...` (as a local's is) |
| 1 whole value, guard, lambda, class's function, `if` of instances | 10 each | 10 each |
| 1 `x = fb.get() + 1` | refused: "'x' needs a type" | 11 |
| 2 `r = sq(3)`: `return r + 1`, named arg, whole value, class's function, guard | refused: "requires a type annotation" | 10, 10, 18, 10, 10 |
| 2 lambda reading `r`; tuple field `t.k + 1` | 10; 3 | 10; 3 |
| 2 `r = hi("a")`, `return r + "?"` | refused | `"a!?"` |
| 3 `x = u.n()` untyped; `x = u.n() + 1` | refused: "'x' needs a type"; "got a ()" | compiles; compiles |
| 3 `x Integer = u.n()`, `x Text = u.n()`, `x = u.get()` | compiles | compiles |
| 4 file-level, named arg, class's function, public `@add.` | refused: "No type for this Identifier" | 6 each |
| 4 bound in a body (`more. = …` in a handler) | refused: "'more.' needs a type" | 6 |
| 4 guard (`if (k <= 0) { return }`, then fires itself) | js 6; erlang hangs | js 6; erlang hangs: filed `erlang-a-silent-function-firing-itself-past-a-guard-hangs` |
| A forwarded `Anything` reply (`return id(n)`, `b.one(n)` on an instance a fn makes) | tagged by its value | tagged by its value |

Gate: the 3,028 string sources the test files hold, compiled on js, erlang and rust on `main` and the
branch. 5 differ on each target. One is `@fileNamed`, refused as written on `main`. The other 4 are one
kind: a file-level cell bound to a call is typed by its reply, not `Anything`. Its tag is static (`"C"`,
`"Integer"`, not `_bvTyOf(…)`), its `as` reads the reply's type, and an Integer's `+` is native (js drops
its Decimal helper).

Not probed: 3 at runtime (the remote parent is a document only, here); rust at runtime.
