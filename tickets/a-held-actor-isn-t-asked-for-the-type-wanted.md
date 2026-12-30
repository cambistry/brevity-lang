---
created: 2026-12-29
---
# Fix: a held actor isn't asked for the type wanted

Problem: an actor under a type of another kind is asked for it (`$as`), in some places and not in others.

```brevity
One = () -> *{
  as Integer = () -> 1
  as Text = () -> "one"
}
c *Anything = One()
@cell = { w Integer = c; return w + 1 }
@union = { o One | null = One(); w Integer = o; return w }

mkOne = () -> One()
Maker = () -> *{ @make = { return One() } }
ri = (c Boolean) : Text -> if (c) mkOne() else "x"
rm = () : Text -> { k = Maker(); return k.make() }
@viaIf = { return ri(true) }
@viaInstance = { return rm() }

@lambda = {
  f = (v Anything) -> { w Integer = v; return w + 1 }
  return f(One())
}
```

| | js | erlang | rust | expect |
|---|---|---|---|---|
| `cell` | `2` | asks out of the file, `to: null` | doesn't build | `2` |
| `union` | refused at the bind, "No matching 'as' clause in actor 'One' for type 'One \| null'" | the same | the same | `1` |
| `viaIf`, `viaInstance` | error | error | `"one/1"`, the address as Text | `"one"` |
| `lambda` | `2` | asks out of the file, `to: null` | asks out, `to: 'one/1'` | `2` |

A file function's `Anything` param and a class function's are right on every target today.

From `fix-a-bind-narrowing-an-actor-to-its-class-errors-at-run-time`:

Found working `a-reply-held-whole-is-typed-by-what-its-source-says` (2026-12-29), on `main` too (1dcb33de6),
every target.

Problem: a typed bind of a name typed `Actor` to the class of the actor it holds lowers to an `AsExpr`
asking the actor (`ask: 'actor'`, src/as_check.js), and the actor doesn't answer `$as` for its own
class: the handler replies an error.

```brevity
@Box = (n Integer) -> *{
  @get = () -> { return n }
}
@typed = {
  a Actor = @Box(2)
  b @Box = a            \ asked `$as :Box`: `ex: { typed: 'error' }`
  return b.get()
}
@bound = {
  a Actor = @Box(2)
  b = a as @Box         \ the same bind (`as` a class, parsed on t/every-name-and-call-has-its-type)
  return b.get()
}
```

`(a as @Box).get()`, a coercion in place, isn't asked: it sends, and replies.

## Expect

The tree marks every place an actor may stand under a type of another kind (src/as_check.js: `holderOf`,
`asksActor`, which matches only a `FunctionCallExpr`), and each target asks it where it lives.

1. **A union with an actor member, and a cell, are held as an `Anything` local is:** asked when the value is
   an actor as it runs, else checked. An actor bound to a union it's a member of is bound as it is.
2. **A declared reply asks through an `if`'s branches,** and through an instance's or another actor's call.
3. **An instance of the file's is asked in the file,** from a lambda too: never on the wire.

- **From `fix-a-bind-narrowing-an-actor-to-its-class-errors-at-run-time`:** an actor answers `$as` for its own class and each it descends from, replying itself, so both
  reply `2` on every target. Decided once, in the front end (notes/codegen-decides-nothing-2026-12-22.md,
  rule 3): an implicit `as` clause per class, say, not a runtime branch per target.
  
  Tests: a runtime test of both binds, every target; with
  `__tests__/types/a_send_needs_a_shape.test.js` taking the bound form.

Tests: a runtime test of each on every target, 1's in `__tests__/types/held_actor_as.test.js`, 2's beside
`keywords/self_as.test.js`'s `valueTyped` steps.

## Merged from

- `a-name-that-may-hold-an-actor-by-a-union-or-a-cell-is-asked`
- `a-declared-type-over-an-if-or-an-instance-call-replying-an-actor-isn-t-asked`
- `an-anything-param-given-a-private-instance-is-asked-on-the-wire`
- `fix-a-bind-narrowing-an-actor-to-its-class-errors-at-run-time`

Each holds its own history, probes and send-backs. What is listed above was rechecked on `main`
(6e6837d42, 2026-12-29), but where it says otherwise.
