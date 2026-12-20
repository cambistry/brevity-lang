---
created: 2026-12-20
---
# An instance's function value replied out of the file is Text on erlang and rust

Found probing `a-group-s-address-from-outside-is-unhandled` (2026-12-20). On `main` (81e3ba5e3) and
that branch alike.

```brevity
Box = () -> *{
  @mk = {
    g = ((x Integer) -> x + 10, else -> 0)
    return &g
  }
}
b = Box()
@boxed = { return b.mk() }
```

| target | `boxed` replies |
|---|---|
| js | `re: '#<:~Box:1:mk:@0>'`, `ty: ['%f', { args: ['Integer'], … }, { args: ['Anything'], … }]` |
| erlang | `re: '\#<:~Box:1:mk:@0>'`, `ty: 'Text'` |
| rust | `re: '\#<:mk:@0>'`, `ty: 'Text'` (unrooted too) |

On erlang and rust the value loses its type on the way out, and is escaped as Text; rust drops its
root path as well.

Related: `a-request-to-an-instance-s-function-value-runs-the-file-s-lambda`,
`a-lambda-an-instance-hands-out-of-the-file-goes-out-unrooted`.

Want: js's reply on every target, with a test.
