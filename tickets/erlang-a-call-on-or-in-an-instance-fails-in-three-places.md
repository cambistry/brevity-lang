---
created: 2026-12-29
commit: https://github.com/cambistry/brevity-lang/compare/main...t/erlang-a-call-on-or-in-an-instance-fails-in-three-places
---
# Fix: erlang: a call on or in an instance fails in three places

Problem: js and rust are right for each.

```brevity
Box = (n Integer) -> *{
  @who = { return "box" }
  @mkBox = { return Box(n + 1) }
}
@replied = { b = Box(1); c = b.mkBox(); return c.who() }          \ an error; expect "box"
```

```brevity
total *Integer = 0
helper = (n Integer) -> n + 1
@W = () -> *{
  k *Integer = 10
  @f = { return k }
  In = () -> *{
    @r = { return @f() + helper(1) }                              \ an error; expect 12
    @lam = {
      g = (x Integer) -> x + k + total + helper(x)
      return g(1)                                                 \ an error; expect 13
    }
    @wr! = {
      k <- k + 1
      total <- total + 2
      return k + total                                            \ an error; expect 13
    }
  }
  @inner = { return In() }
}
@nested = { w = @W(); i = w.inner(); return i.r() }
```

```brevity
@T = () -> *{} ^ { h = () -> 1 }
@U = @T ^ {
  @inLambda = {
    f = () -> { x Integer = 3; return x }
    y Integer = f()
    return y
  }
}
@block = { x Integer = @U.inLambda(); return x }                  \ never replies; expect 3
```

From `fix-an-actor-built-through-a-coerced-class-or-a-singleton-held-as-anything-is-sent-wrong` (found working `a-reply-held-whole-is-typed-by-what-its-source-says`, 2026-12-29, on `t/every-name-and-call-has-its-type`): an actor built through a coerced class is called as a child. js and rust are right.

```brevity
@Box = (n Integer) -> *{
  @get = () -> { return n }
}
pass = (x Anything) -> x
@build = {
  k Actor = pass(@Box)
  m = (k as @Box)(7)
  return m.get()           \ an error, called as a child (`bv_child_call_`); expect 7
}
```

The front end gives the call `to: { kind: 'value' }`; erlang takes `m` for a child by its type (`Box__pub`).
The branch holds `m` as `Actor`, its calls typed by `Box` (src/typing.js `builds`), so erlang replies there;
typing it `Box`, as notes/a-send-needs-a-shape-2026-12-29.md says it is, waits on this.

## Expect

1. **The instance a class's function replies can be called,** by `class(n + 1)` and from a subclass's
   instance too. A file function's was fixed by
   `erlang-and-rust-a-call-on-an-instance-a-function-replies-goes-to-null`.
2. **A nested class's instance reaches each actor enclosing it,** to call, read and write.
3. **A lambda called in a class block's function replies.** Its call probably sends to the block's own
   process and waits on it (a block's functions run in a context, `bv_ctx_self_send`).

4. **A call on an actor built through a coerced class goes by the `to` the front end gives,** `m` typed `Box`
   (notes/codegen-decides-nothing-2026-12-22.md). `__tests__/types/a_send_needs_a_shape.test.js` takes it, every
   target.

Tests: a runtime test of each on every target, 1's beside `__tests__/self/class_inherited.test.js`.

## Merged from

- `erlang-a-call-on-an-instance-a-class-s-function-replies-errors`
- `erlang-a-nested-class-s-instance-can-t-reach-its-enclosing-actors`
- `fix-a-lambda-called-in-a-class-block-s-function-hangs-on-erlang`
- `fix-an-actor-built-through-a-coerced-class-or-a-singleton-held-as-anything-is-sent-wrong` (its erlang half)

Each holds its own history, probes and send-backs. What is listed above was rechecked on `main`
(6e6837d42, 2026-12-29), but where it says otherwise.

## Done

On `t/a-held-actor-is-reached-wherever-it-is-held`, this child's commit.

1. **A bind of an instance's reply holds the instance** (src/codegen/erlang/statements.js, the bind typed
   by a class whose instances run as processes): a call's reply, packed, is taken as its one value,
   the pid, as the other binds of a call take it. One bind fixes items 1 and 2: `c = b.mkBox()` and
   `i = w.inner()` held `{[Pid], []}`, and the call on them sent to the pair (`badarg`).
2. **A class block's process has its scope** (src/codegen/erlang/program.js): a block (`membersOf`)
   takes its scope under its label (`bv_scope_under_`), as a singleton does. Without it, a lambda's
   address in the block's function (`#<:T:inLambda:f>`) was read as another actor's, sent up to the
   file, and never answered.
3. **Item 4 was right** on `main` already: `m = (k as @Box)(7)` replies `7` on every target.

| | js | erlang | rust |
|---|---|---|---|
| `replied`, `class(n + 1)`, from a subclass's instance | right | right | right |
| `nested`, `nestedLam`, `nestedWr` | `12`, `13`, `13` | the same | the same |
| a lambda in a block's function, base and extending | `3`, `4` | the same | the same |
| `build` | `7` | `7` | `7` |

**On rust, found:** with `@build` in the same script as `@toInterface` (`a_send_needs_a_shape.test.js`),
`toInterface`'s call on this program's instance goes out on the wire (`to: 'box__pub/1'`), on `main` too.
It is child 4's bug (a call on this program's actor held as `Anything`). Its ticket now holds the case, and
`@build` has a script of its own until then.

Tests: `__tests__/self/class_inherited.test.js`, "an instance a class's function replies";
`__tests__/classes/nested_instance_replied.test.js`; `__tests__/classes/block_lambda.test.js`;
`__tests__/types/a_send_needs_a_shape.test.js`, "a construction of a class coerced to it". Every target.
`decides_nothing_allowlist.json`: `genChildActorCode` reads `membersOf` 3 times, not 4.
