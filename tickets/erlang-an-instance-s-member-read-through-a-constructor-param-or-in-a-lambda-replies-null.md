---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/erlang-an-instance-s-member-read-through-a-constructor-param-or-in-a-lambda-replies-null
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

## Rechecked 2026-12-15

Fixed on `main` (7be6f761): its repro gives the wanted result on js, erlang and rust. No test in the suite covers it in full. Covered: the call forms (`subclass_interface.test.js:284`, `forwarded_reply.test.js:185`) and published-param reads (`instance_cell_reads.test.js:44`, `instance_replies.test.js:107`). Wants: the two cell reads the bug is about, `K = *(b Box) -> { @f = { return b.n } }` and `g = () -> { return kb.n }` in a class's function.

What remains is test-only. `run-the-reply-shape-report-s-programs-in-the-suite` would cover most of it.

## Done

On `t/erlang-an-instance-s-member-read-through-a-constructor-param-or-in-a-lambda-replies-null`,
test only: the fix is on `main` (Rechecked 2026-12-15).

- `classes/instance_cell_reads.test.js`, "a cell through a class's constructor param, and in a
  class's lambda local: read and called": `Held = *(b Box)`, `b.n` and `b.get()`; `Holder`'s
  `g = () -> { return kb.n }` and `kb.get()`; each `2`; js, erlang, rust, browser.

### Probed

| Shape | `main` (e3078268) | branch |
|---|---|---|
| `K = *(b Box)`, `b.n` (ticket) | `2`, all | the same, now tested |
| the same, `b.get()` | `2`, all | the same, now tested |
| a class's lambda local, `kb.n` (ticket) | `2`, all | the same, now tested |
| the same, `kb.get()` | `2`, all | the same, now tested |
