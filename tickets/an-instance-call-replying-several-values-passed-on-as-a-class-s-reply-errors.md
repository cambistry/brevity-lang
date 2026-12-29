---
created: 2026-12-22
---
# Fix: an instance call replying several values, passed on as a class's reply, errors

Follow-up of `rust-a-ctor-param-s-instance-read-in-a-class-s-lambda-replied-by-return-replies-bracketed`
(its review's step 2, 2026-12-20). On `main` (af01473c2) and that branch alike.

Problem:

```brevity
Box = (start Integer) -> *{
  @n *Integer = start
  @pair = { return @n, 3 }
  @named = { return a: @n, b: 3 }
}
K = (b Box) -> *{
  @direct = { return b.pair() }
  @tail = {
    g = () -> { b.pair() }
    return g()
  }
  @nl = {
    g = () -> { return b.named() }
    return g()
  }
}
k = K(Box(2))
@direct = { return k.direct() }
@tail = { return k.tail() }
@nl = { return k.nl() }
```

erlang rightly replies `[2, 3]`, `[2, 3]` and `{ a: 2, b: 3 }`. js and rust fail:

| | js | rust |
|---|---|---|
| `direct`, a class's handler's `return b.pair()` | `ex: error` | `ex: error` |
| `tail`, a lambda's tail `b.pair()` | `ex: error` | `[2, 3]` |
| `nl`, `return b.named()` in a lambda | `ex: error` | `{ a: 2, b: 3 }` (that branch) |

js's code, from the branch: `direct` replies
`BvObject.splat(BvObject.pack(await this.#_childRead(…, "pair", …)))` and still errors, so the fault
isn't the splat alone. `nl` wraps it in `BvObject.shaped(…, false)`, the named reply read as
positional. `tail` takes `BvObject.one` of the pair. A `return b.pair()` in a lambda (`pl`) and a
file lambda's `return bx.pair()` rightly reply `[2, 3]` on every target.

## Expect

Each replies as erlang does on every target, with a runtime test beside `pl` in
`classes/instance_cell_reads.test.js`.

## Closed (2026-12-29)

Right on `main` (65bd5e8d3). `direct`, `tail` and `nl` reply `[2, 3]`, `[2, 3]` and `{ a: 2, b: 3 }` on js, erlang and rust.
