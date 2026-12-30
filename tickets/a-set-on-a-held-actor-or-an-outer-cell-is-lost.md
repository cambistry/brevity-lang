---
created: 2026-12-29
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-set-on-a-held-actor-or-an-outer-cell-is-lost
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

## Done

On `t/a-held-actor-is-reached-wherever-it-is-held`, this child's commit, on `main` 45ea535e2.

1. **The front end writes a set on every held actor** (src/validate.js `lowerPointerWrites`): a name
   the actor holds (`x = Box(0)`, a plain cell built from a class) and one an enclosing actor holds
   are known in its functions, as a pointer cell is, the nearest one's name winning and a body's
   own bind of the name over both. `x <- 7` is the Box's `set` (it was a write of the name `x`
   itself), and every set on one carries its `className`. Each carries its `receiver`, an
   `Identifier` of its name that the passes after mark as they mark a call's receiver
   (src/outer_reads.js: an enclosing actor's `b` is `to static b in (file), 1 up`). js, erlang and
   rust read the actor from it, as a call's receiver is read, and send to it: js posts by
   `#childFire` (`$set.`) or waits by `#childSend` (`$set`), which take an object or an address.
2. **Scope visibility:** every private `*` cell has its `set.<name>` arm, whatever its type
   (src/parser.js; `PROTECTED_SETTER_TYPES` gone). A class writes its enclosing actor's union,
   `Anything`, optional and term cells.
3. **The inlined set** (src/codegen/rust/statements.js `handleTypedBind_FunctionCallExpr`): the
   ReferenceError is gone on `main` (that call is in `genRustDestructureAssignBody`, which has `sCtx`).
   The branch is reached by a local writer that sets, called in a typed bind (`bump! = (k Integer) ->
   { b <- k, label: "x"; return k }`, `r Integer = bump!(3)`); it now takes its caller's `sCtx`.

| `… <- 7`, then read | js | erlang | rust |
|---|---|---|---|
| a file's `x = Box(0)`, `x <- 7` | `7` | `7` | `7` |
| a file's `b = Store(0)`, set in the file | `7` | `7` | `7` |
| a class's own | `7` | `7` | `7` |
| a file's, set from a class | `8` | `8` | `8` |
| a local, `s = Store(0)` | `9` | `9` | `9` |
| inlined in a typed bind | `3` | `3` | `3` |
| a class's write to a union, `Anything`, optional, term cell | each written | each | each |

**Not done here: a local typed `Actor`** (`s = Store(0); t Actor = s; t <- 9`). It fails at the
bind, before the set: `t Actor = s` asks the Store for the type `Actor` (`$as`), and it has none
(`a-held-actor-isn-t-asked-for-the-type-wanted`, the next child). Also: a call on a name typed
`Actor` is refused ("'t' is Actor, which gives no ops to send. Coerce it to a shape with 'as'"),
so whether a set on one is a send or a refusal is that child's to settle with it.

Tests: `__tests__/classes/set_on_a_held_actor.test.js`, every target;
`__tests__/classes/outer_writes.test.js`, "writes a cell of any type"; `front`:
`classes/set_on_a_held_actor.front.test.js` (the receiver, contracted as `ActorSetStatement.receiver`).
