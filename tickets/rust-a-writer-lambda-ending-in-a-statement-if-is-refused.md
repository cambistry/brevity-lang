---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-writer-lambda-ending-in-a-statement-if-is-refused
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

## Done

On `t/a-body-ends-alike-on-every-target` (the parent's branch), in
`rust-a-return-a-launch-or-a-destructure-has-no-code-in-some-bodies`'s commit, "Rust has code for a
return, a launch and a destructure in each body": rust's inlined call to a local writer drops the
`return self` the front end writes ending its last `if`'s branch (the path falls to the call's end),
and a lambda's arm (src/codegen/rust/handlers.js) writes its guards before its reply, so a writer
calling itself in its `if` (the arm answering it) runs the `if`. Both forms are tested there,
`__tests__/functions/returns_and_launches_in_loops.test.js` ("a writer's lone if runs, its own call
in it too": `go!(3)` replies `4`, `rec!(3)` then `10`, the cell carrying on), every target. This
child's commit is empty, naming that.

### Probed

Run on js, erlang and rust, on `main` (a2e511fa6) and the branch, each a new actor.

| Shape | `main` js / erlang / rust | branch, all three |
|---|---|---|
| the ticket's `g!`, a local writer ending on a statement `if` (`go!(3)`) | `4` / `4` / refused ("An if block can't hold a Return statement") | `4` |
| a local writer firing itself in its last `if` (`rec!(3)`) | `6` / `6` / refused | `6` |
| an actor-level writer ending on a lone `if`, one with a bare `return` in it, a guard (`w!`, `v!`) | right each | right each |
| a class's writer function ending on a lone `if` (`a.add!(3)`, then its total) | `4` each | `4` |
