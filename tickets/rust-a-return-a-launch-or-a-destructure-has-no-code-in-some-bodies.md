---
created: 2026-12-29
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-return-a-launch-or-a-destructure-has-no-code-in-some-bodies
---
# Fix: rust has no code for a return, a launch or a destructure in some bodies

Problem: rust refuses each of these at compile; js and erlang run them (js drops `launch!`'s, a bug of
`each-target-decides-where-a-body-ends`).

```brevity
n *Integer = 0
g. = { n <- n + 1 }
st = (x Integer) -> { return x, k: x }
pair = () -> { return 1, 2 }

@unused = {                                  \ "An if block can't hold a Return statement"; expect 1
  over([1, 2]) (a Integer) -> { if (a == 1) { return }; x = a }
  return 1
}

rg = (f (Integer) -> (Integer, k: Integer), c Boolean) -> { return ...if (c) f(1) else f(2) }
rg2 = (f (Integer) -> (Integer, k: Integer), c Boolean) -> {
  if (c) { return ...f(1) }
  return ...f(2)
}
@forward = { return ...rg(&st, true) }       \ the same words; expect [1, { k: 1 }], rg2's too

@launch! = {                                 \ "a 'LaunchStatement' statement in a loop's body has no code"
  over([1, 2]) (a) -> { g... }               \ expect n 2 after
}

@sorted = {                                  \ "A sort's function is its binds and a value"; expect [1, 2, 3]
  return List.sort([3, 1, 2]) (a Integer, c Integer) -> {
    x Integer, y Integer = pair()
    return a * x < c * x
  }
}
```

From `rust-a-writer-lambda-ending-in-a-statement-if-is-refused`:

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

## Expect

Each compiles and replies as js and erlang do.

- **An `over` standing as a statement** (`unused`) runs its function for its effects: a bare `return` ends
  that element's run (`continue`).
- **A sort's function** takes a destructure by key and by comparator, typed, untyped and positional
  (src/codegen/rust/expressions.js allows only `Assign` there). **A `reduce`'s** the same ("Rust catch body: unsupported
  statement DestructureAssign", through `genRustLabelExitLoop`: from the ticket, not reached by the rerun,
  the sort in its script refused first).

- **From `rust-a-writer-lambda-ending-in-a-statement-if-is-refused`:** a local writer whose last statement is a statement `if` compiles on rust and runs as on js.
  Tests: both forms, every target.

Tests: a runtime test of each on every target, the destructures beside
`__tests__/destructure/in_a_list_function_s_lambda.test.js`.

## Merged from

- `rust-an-unused-over-s-function-with-a-guard-return-compiles`
- `rust-a-function-param-s-forward-from-an-if-or-a-guard-is-refused`
- `rust-a-launch-in-an-over-s-lambda-has-no-code`
- `rust-a-destructure-in-a-sort-s-or-a-reduce-s-function-is-refused`
- `rust-a-writer-lambda-ending-in-a-statement-if-is-refused`

Each holds its own history, probes and send-backs. What is listed above was rechecked on `main`
(6e6837d42, 2026-12-29), but where it says otherwise.

## Done

On `t/a-body-ends-alike-on-every-target` (the parent's branch), commit "Rust has code for a return, a launch
and a destructure in each body", above `each-target-decides-where-a-body-ends`'s.

1. **A replying function's guard whatever follows it** (src/branch_order.js `lowerBody`): what follows a
   guard is its `else` in a function that replies, whatever the rest ends on (on `main`, only a rest that
   always returns), so its last `if` returns on every path (`lowerBodyValues`, child 1). An `over`'s
   function (`unused`), a lambda's, a handler's, a class's. Rust's inlined `over` loop takes the `if` as a
   guard, a `return` its labelled `continue`, the value evaluated for its effects
   (src/codegen/rust/statements.js `genRustOverLoop`).
2. **A forward from an `if` or past a guard** (`rg`, `rg2`): a function taking a function and ending on
   an `if` that returns isn't inlined at its call (`inlinable`); a reply held whole bound in a branch is
   bound whole (`genRustBranchBind`, one place for every guard builder).
3. **A launch in a loop's body** (`genRustStatementLine`): sent, as a body's is.
4. **A destructure in a sort's function**, by key and by comparator, and **in a `reduce`'s** (the catch
   body, `genRustCatchBodyStmt`): as in a body.
5. **A writer ending on a lone `if`**, its branch ending on the `return self` the front end writes
   there: rust's inlined call drops that return (the path falls to the call's end), and a lambda's
   arm (src/codegen/rust/handlers.js) writes its guards before its reply, where `main` wrote them
   only for an arm with no reply, so a writer lambda's `if` was dropped without a word. A statement
   `if` in an inlined body is one in rust's two inlined-body loops.
Tests: `__tests__/functions/returns_and_launches_in_loops.test.js` (1, 2, 3, 5, `over!`'s row from
`each-target-decides-where-a-body-ends`, and a lambda's guard before a bind), and "a destructure in a
sort's or a reduce's function" in `__tests__/destructure/in_a_list_function_s_lambda.test.js`, every
target. `slot_tags.front`'s "a lambda past a guard" reads its tail value where it's returned, in the
guard's `else`.

### Probed

Compiled on js, erlang and rust, on `main` (a2e511fa6) and the branch; run on all three where it compiles.

| Shape | `main` js / erlang / rust | branch, all three |
|---|---|---|
| `unused` (an `over`'s guard before a bind) | `1` / `1` / refused | `1` |
| `forward`, `forward2` (`rg`, `rg2`) | right / right / refused | `[1, { k: 1 }]`, `[2, { k: 2 }]` |
| `launch!`, then `n`; `over!`, then `n` | `n` 0 / right / refused | `2`; `203` |
| `sorted` (a comparator's typed destructure), by key untyped, `reduce` by position and key | right / right / refused | `[1, 2, 3]`, `[1, 2, 3]`, `12` |
| a local writer ending on a lone `if` (`go!(3)`), one firing itself in it (`rec!(3)`) | `4`, `6` / the same / refused | `4`, `6` |
| a guard before a bind: handler, file function, class's function | right each | right each |
| a lambda's guard before a bind, typed / untyped (`lam(-1)`) | js `-4` / erlang replies the actor's address / refused | `-4`, `-5` |
| an `over`'s `return 9` on one element (`overValue!`) | js `4` / erlang `6` (ran on) / refused | `4` |
| an actor-level writer ending on a lone `if` (`w!`), one with a bare `return` in it, a guard (`v!`) | right each | right each |
Gate: the 3,348 template sources the test files hold, compiled on each target at child 1's commit and here.
Each difference is a guard's rest moved into its `else`; on rust also the `over` loop's label, a
tuple bind's call scope set before it, and a writer lambda's guard in its arm. The full suite's
mutation sample met one new equivalence, accepted in `__tests__/syntax/mutation.test.js`: a function
after a call's parens is its last arg, so `f(p: 100,) (v) -> …` is a trailing comma.
