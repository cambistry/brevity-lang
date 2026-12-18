---
created: 2026-12-18
---
# A value bound again at file level is an internal error

Found settling `a-function-passed-to-another-file-actor-is-refused-unhandled` (2026-12-18), on
`main` (2bfac507):

```brevity
g = 5
fn = () -> g
x = fn()
g = 6
@go = () -> fn()
```

Compiling gives "internal: 'g' was bound with no type".

Decided (the user, 2026-12-18): **legal.** The first binding is typed by inference (`g Integer`),
the second checked against it, as a body's rebinding is. Taken as in a handler (where `g = 5`,
`fn = () -> g`, `g = 6`, `fn()` replies 5): `fn` reads `g` as bound where `fn` is made, so `x` and
`go` are 5; a handler reading `g` itself reads the last binding, 6.

## Want

- The program above compiles and `go` replies 5, `x` is 5, and a handler `@g = () -> g` replies
  6: a runtime test on every target.
- `g = 6` after `g = 5` is checked against the inferred type: `g = "a"` is a compile error, as in
  a body.
