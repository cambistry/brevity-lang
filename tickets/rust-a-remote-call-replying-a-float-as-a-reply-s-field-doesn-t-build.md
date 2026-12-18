---
created: 2026-12-15
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-remote-call-replying-a-float-as-a-reply-s-field-doesn-t-build
---
# Rust: a remote call replying a Float, as a reply's field, doesn't build

Found probing `every-target-writes-and-reads-a-number-by-its-lexeme`. Rust only, on `main`
(2a9102cb) as on that branch.

```brevity
use Svc = "/s" as {
  float () -> (Float)
  take (Float) -> (Float)
}
@a = { return r: Svc.float() }
@b = { return r: Svc.take(4e0) }
```

Each fails to build: `error[E0308]: mismatched types … self.await_response(&send_id) expected
'f64', found 'Value'`. Bound first (`x Float = Svc.float()`, as `type_coercion.test.js`'s
`floatBare`), it builds and runs. js and erlang run both.

Want: both build and reply `re: { r: … }`, `ty: { r: 'Float' }`. Test: the case above, runtime,
every target.

## Done

On `t/rust-a-remote-call-replying-a-float-as-a-reply-s-field-doesn-t-build`.

- A call on an actor in a reply's field is bound first (`as_check`), untyped: `asraw1_r = Svc.float()`.
  Rust's untyped bind took a call to a remote instance or an address-holding value as a remote
  call, but not one to a dependency (`isOpreAddressed`), which only the typed bind counted: it
  went to the generic bind, typed by the call's reply (`f64`) and given its raw `Value`. Not a
  Float alone: an Integer's and a Text's field failed the same. Both binds now ask one
  `isRemoteDotCall` (src/codegen/rust/statements.js).
- Tests, `types/type_coercion.test.js`: a Float field, a call given a Float, an Integer's and a
  Text's fields; every target.

### Probed

| Shape | `main` js / erlang / rust | branch js / erlang / rust |
|---|---|---|
| `return r: Svc.float()` (ticket) | `{ r: 2.5 }` / the same / doesn't build | `{ r: 2.5 }`, all |
| `return r: Svc.take(4e0)` (ticket) | `{ r: 4.5 }` / the same / doesn't build | `{ r: 4.5 }`, all |
| `r: Svc.int()`, `r: Svc.text()` | right / right / doesn't build | right, all |
| `r: Svc.float(), s: 1` | right / right / doesn't build | right, all |
| in a class's function | right / right / doesn't build | right, all |
| in a guard (`if b { return r: … }`) | right / right / doesn't build | right, all |
| in a lambda | `{ r: {} }` / `{ r: 2.5 }` / doesn't build | the same as `main` |

The lambda's is a gap of its own (the field isn't bound first in a lambda), on `main` as here:
filed `a-remote-call-as-a-lambda-s-reply-field-isn-t-awaited`.
