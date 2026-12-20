---
created: 2026-12-20
---
# A request to an instance's function value runs the file's lambda of that name

Found probing `a-group-s-address-from-outside-is-unhandled` (2026-12-20). On `main` (81e3ba5e3) and
that branch alike, on js, erlang and rust.

```brevity
@lam = { g = (k Integer) -> k + 1; return &g }
Box = () -> *{
  @mk = {
    g = ((x Integer) -> x + 10, else -> 0)
    return &g
  }
}
b = Box()
@boxed = { return b.mk() }
```

On js, `boxed` replies `#<:~Box:1:mk:@0>`. A request to it from outside,
`{ op: { '@0': 5 }, ty: 'Integer', to: ':~Box:1:mk:@0', fr: 't' }`, replies `re: 6` on every
target: `@lam`'s `g` (`5 + 1`), the file's own `@0` arm, never the instance's overload (`15`).
The request isn't routed into `b`; the file answers its op by name.

Related: `a-lambda-an-instance-hands-out-of-the-file-goes-out-unrooted` (the address handed out),
`an-instance-s-function-value-replied-out-of-the-file-is-text-on-erlang-and-rust`.

Want: a request to an instance's function value, at its root path, reaches that function in the
instance, with a test on every target; one to an address nothing answers is unhandled, never
another function's.
