---
created: 2026-12-22
---
# Fix: A declared type over an `if` or an instance call replying an actor isn't asked

Follow-up of `a-function-s-value-that-is-an-actor-typed-text-isn-t-asked`, from its review. That
branch asks the actor a function's value is when its declared type is another kind, but only for a
direct function call (`src/as_check.js` `asksActor` matches a `FunctionCallExpr`).

Problem: two shapes beside it still go out unasked, on `main` and that branch alike:

```brevity
One = *() -->
  as Text = () -> "one"
end One
mkOne = () -> One()
Maker = *() -->
  @make = { return One() }
end Maker
ri = (c Boolean) : Text -> if (c) mkOne() else "x"
rm = () : Text -> {
  k = Maker()
  return k.make()
}
@viaIf = { return ri(true) }
@viaInstance = { return rm() }
```

| | js | erlang | rust |
|---|---|---|---|
| `viaIf` (and `if (c) "x" else mkOne()`, `false`) | `ex: error` | `ex: error` | `"one/1"` (the address as Text) |
| `viaInstance` | `ex: error` | `ex: error` | `"one/1"` |

Expect: both reply `"one"` on every target, the actor asked (`$as`) wherever a value replying one
stands under a declared type of another kind: an `if`'s branch, an instance's or another actor's
call. A runtime test beside `keywords/self_as.test.js`'s `valueTyped` steps.

## Closed (2026-12-29)

Merged into `a-held-actor-isn-t-asked-for-the-type-wanted`.
