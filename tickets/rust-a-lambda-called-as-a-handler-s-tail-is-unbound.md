---
created: 2026-12-06
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-lambda-called-as-a-handler-s-tail-is-unbound
---
# rust: a lambda called as a handler's tail is unbound

```brevity
@go = (n Integer) -> {
  f = (j Integer) -> j * 2
  f(n)
}
```

doesn't build on rust: `error[E0425]: cannot find value 'f' in this scope`. The handler's
`let f` isn't emitted, and the tail call goes through `self.call_fn_at(…, &f, …)`. Bound first
(`r Integer = f(n)` then `r`), the call is inlined and builds. js and erlang run it.
Met in `a-bind-evaluates-to-its-left-hand-side`.
