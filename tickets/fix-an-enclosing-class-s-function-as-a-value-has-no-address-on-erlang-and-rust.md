---
created: 2026-12-30
after: a-class-can-t-use-the-file-s-function-as-a-value
---
# Fix: an enclosing class's function as a value has no address on erlang and rust

Problem: in a class declared in a class, `&k` of the enclosing class's `k` is refused on erlang and rust
("'&k', a function of the enclosing class 'A', as a value has no address"). js gives its address,
`#<:~A:1:~k>`, and a call through it reaches `A`'s instance. On `main` (45ea535e2) it was an error on js and
erlang and didn't build on rust.

```brevity
apply = (h (Integer) -> (Integer), n Integer) -> h(n)
A = () -> *{
  k = (n Integer) -> n + 100
  N = () -> *{
    @called = { return apply(&k, 1) }            \ expect 101
    @mapped = { return List.map([1, 2], &k) }    \ expect [101, 102]
    @outer = { f = &k; return f }                \ expect "#<:~A:1:~k>", as N's own `&m` is "#<:~A:1:~N:1:~m>"
  }
  n = N()
  @called = { return n.called() }
  @mapped = { return n.mapped() }
  @outer = { return n.outer() }
}
a = A()
@called = { return a.called() }
@mapped = { return a.mapped() }
@outer = { return a.outer() }
```

The front end marks the reference (`FnRef.outerFn`, its `to` the enclosing actor's, src/outer_reads.js,
src/call_to.js), from `a-class-can-t-use-the-file-s-function-as-a-value`. js addresses it under the chain's
actor (`this.#chain[up - 1]._own(…)`). erlang's chain holds `{Class, Pid}`, and an instance's address is
published by the file's actor as it first leaves (`bv_wire_own_`, `bv_wire_built_`): the instance has none
of its own to put under. rust's chain is alike.

## Expect

- **The enclosing actor's address, its function's under it,** on every target, and a call through it
  reaching that actor's instance.

Tests: a runtime test of each row on every target.

## Waits on

`a-class-can-t-use-the-file-s-function-as-a-value` (Accepted, not landed): it marks the reference (`FnRef.outerFn`) that this ticket's erlang and rust work reads, and js's address comes from it. On `main` d105e0bb2 none of it is there. The ticket's example fails on every target: js and erlang reply `error` to `called` and `mapped`, js errors on `outer` and erlang replies `#<:~A:1:~N:1:~k>` (under N, not A), and rust doesn't build (`no method named k_fn`).
