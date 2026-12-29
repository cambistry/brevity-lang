---
blocked: design
created: 2026-12-20
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-class-s-writing-lambda-given-to-the-file-s-function-errors
---
# Fix: A class's writing lambda given to the file's function errors

Found probing `a-body-s-writing-local-function-passed-by-reference` (2026-12-20). On `main`
(165220cf9), js, erlang and rust.

Problem:

```brevity
run! = (f () => (Integer)) : Integer -> { return f() }
K = () -> *{
  k *Integer = 0
  @lam! = () : Integer -> run!(() -> {
    k <- 7
    return 8
  })
  @k = { return k }
}
kk = K()
@lamClass! = { return kk.lam!() }
@kv = { return kk.k() }
```

`lamClass!` replies `ex: { "lamClass!": "error" }`. The same with a local function of the class's
handler (`g! = () -> { k <- 5; return 6 }`, `run!(&g!)`), on that ticket's branch: js
`ex: error`, erlang no reply (the harness times out at 60 s), rust right (`6`, then `kv` `5`).

Expect: `lamClass!` replies `8`, then `kv` `7`, and the local function's `6` then `5`, on every
target, a test beside `__tests__/functions/local_writing_fn_by_reference.test.js`.

## Done

A class gave the file a lambda as its bare label (js `"~_lambda_0"`, erlang `<<"~_lambda_0">>`,
rust `"~_lambda_0"`), which the file took for one of its own; and a class's `&g` as its own address
(`#<:local:g>`). Each now goes up at its address from the file's root, as a child's own function
value comes back (`#<:~K:1:lam!:@0>`), and the file calls it there:

- js: `_rootedOwn` beside `_rootPath`, for an outer call's lambda (written addressed) and `&f` args.
- erlang: an outer call's lambdas written addressed (`erlRootedFn`, `bv_from_`). A class waiting on
  `outer_self_send` answers a call back to it (`bv_outer_await_`): it hung there, and the file waited
  on it.
- rust: an outer call's lambda takes the general path (`rustLambdaWireRef`, `bv_own_fn`).

Test `__tests__/functions/class_fn_value_to_the_file.test.js`, every target: a writing lambda (its
write the instance's), a reading one, a local `&g`, one that captures a param, a private
function `&h`, one from a class in a class, one from a private singleton. Its own file: the
neighbour the ticket named is on an unlanded branch.

The `&g!` case needs `a-body-s-writing-local-function-passed-by-reference`: filed
`a-class-s-writing-local-function-given-to-the-file-s-function-is-tested` (To Do).

### Probed

`main` is origin/main 165220cf9; each step run alone there.

| shape | main js | main erlang | main rust | branch js / erlang / rust |
|---|---|---|---|---|
| a writing lambda (`lamClass!`) | fails | fails | fails | `8`, then `kv` `7` |
| a reading lambda (`readClass`) | fails | fails | fails | `8` after it (`k` `7`) |
| a local `&g` (`localClass`) | fails | no reply (60 s) | fails | `9` |
| a lambda capturing a param (`cap`) | fails | fails | fails | `5` |
| a private function `&h` (`own`) | right | no reply (60 s) | fails | `20` |
| from a class in a class (`nest`) | fails | fails | fails | `30` |
| from a private singleton (`single!`) | fails | fails | fails | `40`, then `sv` `4` |
| `lambda_value`, `closure_address`, `closure_captures`, `closure_subscribe_interop` | | | | pass, every target |

Not probed: a class's function value given to the file's function and passed on from there to
another instance.

## Sent back from review (2026-12-21)

The ticket's cases are right on every target once merged onto `main`. Two things:

1. **Regression, js: a function value an instance holds by a param, relayed up to the file's
   function, is rooted at the instance.**

   ```brevity
   look = (f () -> (Integer)) : Integer -> { return f() }
   B = () -> *{ @relay = (f () -> (Integer)) : Integer -> look(&f) }
   bb = B()
   A = () -> *{
     a *Integer = 3
     @viaB = () : Integer -> bb.relay(() -> a + 10)
   }
   aa = A()
   @viaB = { return aa.viaB() }
   ```

   main js and erlang reply 13 (right); the branch's js `ex: { viaB: error }` (erlang 13). B's `&f`
   is generated `this._rootedOwn(f)`, and `_rootedOwn` prefixes B's root path to any `#<:…>`, A's
   lambda's included.
2. **Merge conflict in `src/codegen/rust/expressions.js`.** `main`'s f14ca9cc0 ("rust: a lambda
   given to the file's function stores what it captures") already sends every positional lambda
   through `rustLambdaWireRef`, which covers this branch's rust hunk; `main` passes every case of
   `class_fn_value_to_the_file.test.js` on rust.

Steps:
1. Rebase onto `main`; take `main`'s side of the rust conflict (the branch's rust hunk drops).
2. js: wrap an `&` arg in `_rootedOwn` only when it names the class's own function or local,
   never a param or a value it holds (or have `_rootedOwn` leave an address not its own alone).
3. The `viaB` relay above in `class_fn_value_to_the_file.test.js`, replying 13, every target.

### Answered (2026-12-21)

1. **Rebased onto `main`** (af01473c2). Rust: `main`'s side taken, and the branch's rust hunk
   dropped (`main` sends every positional lambda through `rustLambdaWireRef`). Erlang
   `expressions.js` conflicted too: `main`'s `sCtx?.refVars` and the branch's
   `{ wire: !!expr.lambdasUp }`, both kept.
2. **js: `_rootedOwn` roots only a value of its own:** one no arm of the instance answers
   (`_armOf`), a param it holds or another actor's, goes as it is.
3. **Test:** the `viaB` relay in `class_fn_value_to_the_file.test.js`, `13`, every target.

Filed: `a-file-lambda-relayed-back-to-the-file-through-an-instance-errors` (Exterminate).

### Probed (2026-12-21)

`main` af01473c2, the branch, js / erlang / rust.

| shape | main | branch |
|---|---|---|
| A's lambda relayed by `bb.relay(&f)` to the file's `look` (`viaB`) | 13 / 13 / 13 | 13 / 13 / 13 |
| A's lambda passed on by `bb` to `cc.relay(&f)`, then to `look` (`on`) | 33 / 33 / 33 | 33 / 33 / 33 |
| the file's lambda relayed back through `bb.relay` (`fromFile`) | error, all | error, all: filed |
| `look(f)`, a function param passed bare | refused "use &f" | the same |
| `class_fn_value_to_the_file.test.js`, every case | | pass, js / erlang / rust / browser |

## Blocked

2026-12-22, at the bulk landing (the user): waits on the coming restructure. Accepted, but not
landed: its branch and `a-class-s-function-giving-a-lambda-to-the-file-s-function-errors-on-js-and-erlang` each add their own mechanism for the same call (a class's function value
reaching the file's actor, or an actor under it), and the root-path rule (`an-inner-actor-names-the-actor-around-it-by-its-root-path`, landing now)
replaces the routing they build on (B's js `_rootedOwn` and erlang `bv_outer_await_`/`lambdasUp` against A's `_fromChild`/`bv_up_await_`/`lambdasLeave`; B conflicts with root-path in js classes.js). Rebuilt on that rule after the restructure, with one
mechanism for every target's call back into a class; its tests are what the rebuilt code passes.

## Closed (2026-12-29)

Right on `main` (65bd5e8d3). `lamClass!` replies `8`, then `kv` `7`; the local function `6`, then `5`; the `viaB` relay `13`; on js, erlang and rust. Tests: `__tests__/functions/class_fn_value_to_the_file.test.js`. This ticket's own branch was not landed.
