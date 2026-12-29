---
created: 2026-12-29
commit: https://github.com/cambistry/brevity-lang/compare/main...t/fix-erlang-runs-the-statements-after-a-guard-before-it
---
# Fix: erlang and rust run the statements after a guard before it

Found readying `retire-the-reply-shape-matrix-for-targeted-tests` (2026-12-29), whose runtime case
for the harvested read "a recursive local function replying several values" hangs on erlang. The
same on `main` (5af0c8b46).

Problem: in a handler or a lambda, a guard (`if c { return … }`) that isn't the body's first
statement has the statements after it emitted before its `case`. They run whether or not the guard
returns: a writer writes, and a recursive call guarded by it never ends.

```brevity
count *Integer = 0
two! = () -> {
  count <- count + 1
  return 1, 2
}
@g! = (k Integer) -> {
  if k <= 1 { return 0 }
  a, b = two!()
  return a + b
}
@c = { return count }
```

`@g!(1)` then `@c`: js replies `0`, then `0`. Erlang's `pub_g__w_0` binds
`{Tmp_2_pos, Tmp_2_named} = … self_send(<<"~two!">>, …)` before `case is_truthy((K__1 =< 1))`,
so `count` is `1`. The lowered tree has the guard first. src/codegen/erlang/program.js keeps the
locals inside the guard's `false` branch only when the guard is `body[0]` (`hasLeadingGuard`); a
param's bind before it (`Assign k`) is enough to lose it. A lambda's body (the `h!:f!` arm) the same.

```brevity
@span = (n Integer) -> {
  span = (k Integer) -> {
    if k <= 1 { return (1, 1) }
    lo, hi = span(k - 1)
    return (lo, hi + k)
  }
  x, y = span(n)
  return (x, y)
}
```

`op: { span: 4 }`: js replies `re: [1, 10], ty: ['Integer', 'Integer']`; erlang never replies.

Expect: each statement runs after the guards before it, in a handler, a private function, a class's
function and a lambda; several guards in turn, each's rest inside its `false` branch. The runtime
cases above on every target: `retire-the-reply-shape-matrix-for-targeted-tests`'s
`__tests__/types/reply_harvested_reads.test.js` holds `@span`'s, and a test beside the guard tests
the writer's.

## Done

The cause is the front end's: src/branch_order.js makes a guard's rest its `else` (rust and erlang
emit a guard after the body's locals), but kept the order for a body that destructured a reply,
made an actor or bound a function, and for a guard that was a function's first statement. Rust
and erlang alike ran those before the guard; `@g!` above wrote on both. Now whatever follows a
guard is its `else`, the first statement's included.

Rust's guard chain as a value (src/codegen/rust/expressions.js `buildRustGuardChainExpr`, an
inlined lambda's) emitted only a branch's binds, and dropped any other statement without a word:
on `main`, a write in a lambda's guard branch (`if j <= 1 { bump!(); return 0 }`) never wrote.
Each statement is emitted as `buildRustGuardBlock` emits it.
A rust branch's bind making the file's own class (`child class = class(rest)`, past a leading
guard in `__tests__/self/self.test.js`) is made as a body makes it (`genRustBranchBind`).
A rust branch's bind of a name to another (`held Text = body`) moved it, so a later read of it
didn't build (`use of moved value`), on `main` too wherever a branch held one; it copies it, as a
body's bind does (`rustBindValue`). The board's `view/editor.bv` met it once its guard's rest moved.

Tests: `__tests__/front/functions/guard_order.front.test.js` (the rest is the guard's `else`: a
destructure, an actor made, a function bound; past two guards) and
`__tests__/functions/guard_order.test.js`, every target (each past its guard or not; two guards in
turn; in a function, a class's function and a lambda; a write in a guard's own branch). The
recursive `@span` replies `[1, 10]` on erlang; its runtime case is
`retire-the-reply-shape-matrix-for-targeted-tests`'s, since rust's compile of it is
`fix-rust-compiling-a-destructure-of-a-recursive-local-function-s-reply-never-ends`.

### Probed

`count` after each with its guard taken (`k = 1`), and the reply past it (`k = 2`, `3`).

| After a guard | main js | main erlang | main rust | branch js | branch erlang | branch rust |
|---|---|---|---|---|---|---|
| a destructure of a writer's reply, in a handler | 0 | 1 | 1 | 0 | 0 | 0 |
| the same, past a bind (`x Integer = k + 1`) | 0 | 1 | 1 | 0 | 0 | 0 |
| the same, in a function, a class's function | 0 | 1 | 1 | 0 | 0 | 0 |
| the same, in a lambda (its first statement the guard) | 0 | 1 | 1 | 0 | 0 | 0 |
| an actor made of a writer's value | 0 | 1 | 1 | 0 | 0 | 0 |
| a function bound beside a writer's value | 0 | 1 | 1 | 0 | 0 | 0 |
| a bind, a typed bind, a List destructure, a call | 0 | 0 | 0 | 0 | 0 | 0 |
| a guard leading a handler, a call after it | 0 | 0 | 0 | 0 | 0 | 0 |
| between two guards (`k = 1, 2, 3`) | right | 1 at `k = 1` | 1 at `k = 1` | right | right | right |
| a write in a lambda's guard branch | 1 | 1 | 0 | 1 | 1 | 1 |
| a name bound to another past a guard, read again (rust) | right | right | doesn't build | right | right | right |
| `@span` (a recursive local function, guarded) | `[1, 10]` | hangs | compile overflow | `[1, 10]` | `[1, 10]` | compile overflow (filed) |

Not probed: a guard in a class's construction body, in a loop, the deferred path.
