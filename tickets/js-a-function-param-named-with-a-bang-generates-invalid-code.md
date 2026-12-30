---
created: 2026-12-29
---
# Fix: js: a function param named with a `!` generates invalid code

Found trying examples for `a-grant-reaches-a-callee-known-by-value-or-by-its-document`.

Problem: a param that holds a writing function, itself named `f!`, compiles, and the js module
doesn't load: `SyntaxError: Private field '#dispatch' must be declared in an enclosing class`. The
arm's params are bound as `const [f!] = _s.positional`, while its calls read `f$w`. Named `f`, the
same runs.

```brevity
a *Integer = 0
@a = () -> a
twice! = (f! () => ()) -> {
  f!()
  f!()
}
@go! = () -> { twice!(() -> { a <- a + 1 }) }
```

Erlang's and rust's generated code holds no `f!`; neither was run.

Expect: `go!` leaves `a` at 2, on every target.

## Closed (2026-12-29)

Merged into `a-call-through-a-function-param-reaches-another-name-than-the-param-s`.
