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

## Expect

The tree marks every place an actor may stand under a type of another kind (src/as_check.js: `holderOf`,
`asksActor`, which matches only a `FunctionCallExpr`), and each target asks it where it lives.

1. **A union with an actor member, and a cell, are held as an `Anything` local is:** asked when the value is
   an actor as it runs, else checked. An actor bound to a union it's a member of is bound as it is.
2. **A declared reply asks through an `if`'s branches,** and through an instance's or another actor's call.
3. **An instance of the file's is asked in the file,** from a lambda too: never on the wire.

Tests: a runtime test of each on every target, 1's in `__tests__/types/held_actor_as.test.js`, 2's beside
`keywords/self_as.test.js`'s `valueTyped` steps.

## Merged from

- `a-name-that-may-hold-an-actor-by-a-union-or-a-cell-is-asked`
- `a-declared-type-over-an-if-or-an-instance-call-replying-an-actor-isn-t-asked`
- `an-anything-param-given-a-private-instance-is-asked-on-the-wire`

Each holds its own history, probes and send-backs. What is listed above was rechecked on `main`
(6e6837d42, 2026-12-29), but where it says otherwise.
