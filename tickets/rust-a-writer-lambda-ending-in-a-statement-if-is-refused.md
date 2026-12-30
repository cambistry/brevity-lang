---
created: 2026-12-09
---
# Fix: Rust refuses a writer lambda ending in a statement `if`

From the review of `rust-a-recursive-local-function-s-destructure-has-no-generation`.

Problem:

```brevity
total *Integer = 0
@go! = (n Integer) -> {
  g! = (k Integer) -> {
    total <- total + k
    if (k > 1) { total <- total + 1 }
  }
  g!(n)
  return total
}
```

Rust refuses it at compile: "An if block can't hold a Return statement". Js and erlang compile it
(not run). The same with a recursive `f!` whose `if` holds `f!(k - 1)`, on that ticket's branch;
on `main` (d051ea69) the recursive form is refused earlier ("a 'SetStatement' in recursive
function 'f!' has no generation").

Expect: a local writer whose last statement is a statement `if` compiles on rust and runs as on js.
Tests: both forms, every target.

## Closed (2026-12-29)

Merged into `rust-a-return-a-launch-or-a-destructure-has-no-code-in-some-bodies`.
