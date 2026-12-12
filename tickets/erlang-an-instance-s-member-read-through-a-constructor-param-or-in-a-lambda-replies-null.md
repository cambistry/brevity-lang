---
created: 2026-12-09
---
# Erlang: an instance's member read through a constructor param, or in a lambda, replies null

Follow-up of `erlang-a-class-reading-an-instance-s-cell-is-unsupported`, from its review. Each in
a script of its own, run on js and erlang, on that ticket's branch merged onto `main` d00092ff and
on `main` alone.

```brevity
Box = *(start Integer, @label: Text = "y") -> {
  @n *Integer = start
}
```

A class's constructor param holding the instance:

```brevity
K = *(b Box) -> {
  @f = { return b.n }
}
k = K(Box(2))
@go = { return k.f() }
```

A lambda local reading an instance the class holds:

```brevity
K = *{
  kb = Box(2)
  @f = {
    g = () -> { return kb.n }
    return g()
  }
}
k = K()
@go = { return k.f() }
```

| | js | erlang, `main` and the branch |
|---|---|---|
| each | `re: [2]` | `re: [null], ty: ['Integer']` |

Both compile on every target. Rust wasn't run. The call form (`b.get()`, `kb.get()`) in the same
two places wasn't tried: check it first.

Beside them, these reply `2` on erlang: the instance in a class's bind (`kb = Box(2)`), in a cell
(`kb *Box = Box(2)`), as a function's param (`@f = (b Box) -> …`).

Want: each replies `2` on every target. Tests: runtime, every target, the read and the call form.

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `program: an instance's cell read through a class's constructor param`
- `program: an instance's cell read in a class's lambda local`
