---
created: 2027-01-02
branch: t/fix-rust-a-lambda-s-param-is-typed-as-another-function-s-param-of-its-name
---
# Fix: rust: a lambda's param is typed as another function's param of its name

Found working `fix-rust-repointing-a-class-s-union-cell-holding-an-actor-then-reading-it-doesn-t-build`
(2027-01-02). On `main` (d105e0bb2).

Problem:

```brevity
@a = (x Integer) -> { return x + 1 }
@b = (v Anything) -> {
  f = (x Anything) -> {
    n Integer = x
    return n
  }
  return f(v)
}
```

```
→ { id: '1', op: { b: 4 }, ty: 'Integer', fr: 'c' }
js, erlang  ← { id: '1', re: 4, ty: 'Integer', to: 'c' }
rust        doesn't build: error[E0308]: mismatched types: `let n: BigInt = x.clone();` expected `BigInt`, found `Value`
```

`@a`'s `x Integer` reaches the lambda's `x Anything`: rust reads it as a BigInt, and the bind, for a
value held as `Anything`, as no check. Renaming either `x` builds.

Expect: rust builds it and replies 4; a lambda's param is typed by its own declaration. Which type a
name has is the front end's (each param's `typeEnc`), not a table by name.

Tests: a runtime test, every target, beside the lambda cases of `__tests__/types/held_actor_as.test.js`.
