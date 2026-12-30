---
created: 2026-12-29
---
# Fix: a set on a held actor, or on an outer cell, is lost

Problem: a set on an actor a file or a class holds, or on a local typed `Actor`.

```brevity
Box = (s Integer) -> *{
  v *Integer = s
  set = (n Integer) -> { v <- n }
  @v = { return v }
}
x = Box(0)
@one! = { x <- 7; return 1 }                 \ then x.v(): js, erlang an error; rust null; expect 7

Store = (seed Integer) -> *{
  p *Integer = seed
  set = (val Integer, label: l Text) -> { p <- val }
  @pos = { return p }
}
```

| `b <- 7, label: "x"`, then `b.pos()` | js | erlang | rust |
|---|---|---|---|
| a file's `b = Store(0)`, set in the file | `7` | `7` | refused, "rust has no dispatch for a set on 'b'" |
| a class's own `b = Store(0)` | `7` | `7` | refused, the same |
| a file's, set from a class | error | the generated code doesn't compile | refused, the same |
| a local, `s = Store(0); b Actor = s` | error | error | refused, the same |

Problem: a class's write to its enclosing actor's cell is dropped, on every target, for a cell of any type
but `Integer`, `Text`, `Boolean`, `List` or `Decimal`.

```brevity
term P(Integer)
either *Integer | Text = 0
a *Anything = 0
o *Integer? = 0
p *P = P(0)
@W = () -> *{ @w! = { either <- "a"; a <- "a"; o <- 5; p <- P(6) } }     \ each keeps its first value
```

From `rust-an-inlined-body-s-actor-set-reads-an-undefined-sctx`:

Problem: in `src/codegen/rust/statements.js`, `handleTypedAssign_FunctionCallExpr`: the branch
inlining a callee's body handles an `ActorSetStatement` with `genRustActorSet(bs, typeEnv, sCtx)`,
but the function has no `sCtx` (eslint `no-undef`, on `main` since 044595b5). Reaching that branch
throws a ReferenceError in codegen, not a Brevity error.

Not reproduced from source yet: a typed bind of a call to a writer that sets an actor (`b <- n: k`
in `bump!`, `r Integer = bump!(k)` in `@go!`) stopped earlier, at "Cannot set 'b': it doesn't name
an actor" (a file-level instance).

## Expect

1. **Whether a set is a write or a send, and the class it goes to, is written by the front end** for every
   held actor, as `className` is for a pointer cell. Every row replies `7`, as a local's and a pointer
   cell's do. `x <- 7` is likely written as a cell's, over the actor the name holds (not checked).
2. **Normal scope visibility** (the user, 2026-12-29): code inside an actor, a class declared in it
   included, writes any of the actor's `*` cells, public or private, whatever the cell's type. Code outside
   it writes only its public (`@`) cells. A write the rule doesn't allow is a compile error where it's
   written, never a message no arm answers. The cause: `PROTECTED_SETTER_TYPES` and the `set@` synthesis
   (src/parser.js).

- **From `rust-an-inlined-body-s-actor-set-reads-an-undefined-sctx`:** the branch generates the set, or is gone. Find a shape that reaches it (an actor param, or a
  class's cell), then pass the context the other handlers pass, or drop the branch if nothing reaches
  it.
  
  Tests: runtime, every target, of the shape found; else a removal of the dead branch.

Tests: a runtime test of each on every target, 2's in `__tests__/classes/outer_writes.test.js`.

## Merged from

- `one-value-set-on-a-file-s-held-actor-breaks-it`
- `rust-a-set-of-several-values-on-a-file-s-held-actor-has-no-dispatch`
- `a-write-to-a-cell-with-no-setter-is-dropped-silently`
- `rust-an-inlined-body-s-actor-set-reads-an-undefined-sctx`

Each holds its own history, probes and send-backs. What is listed above was rechecked on `main`
(6e6837d42, 2026-12-29), but where it says otherwise.
