---
created: 2026-12-29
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
