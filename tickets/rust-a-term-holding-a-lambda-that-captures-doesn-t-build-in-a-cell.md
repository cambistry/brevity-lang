---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-term-holding-a-lambda-that-captures-doesn-t-build-in-a-cell
---
# Rust: a term holding a lambda that captures doesn't build, set in a cell

Found probing `a-lambda-given-to-an-instance-other-than-as-a-call-s-arg` (2026-12-09). On `main`
(795d48d2) and that branch alike.

```brevity
term H(fn: () -> (Integer))
h *H = H(fn: () -> 0)
@keep! = (n Integer) -> { h <- H(fn: () -> n + 3) }
@later = { return h.fn() }
```

Js and erlang reply `0`, then `13` after `keep!` with `10`. Rust doesn't build: "cannot find
value `n` in this scope" and "cannot borrow `self.state` as mutable more than once". The same
held in an instance's cell, given the lambda from outside (`h <- H(fn: f)`), builds and replies
(`functions/lambda_value.test.js`).

Done when: the shape replies on rust, with a runtime test on every target.

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `a call of a term's lambda field in a cell`
- `program: a call of a term's capturing lambda field in a cell, after a write`

## Done

On `t/rust-a-term-holding-a-lambda-that-captures-doesn-t-build-in-a-cell`.

- On `main` (2bfac507) the shape builds on rust, but `later` errors from the first call: the file
  cell's first value, `H(fn: () -> 0)`, writes `#<:@0>` for its lambda, and no arm answers it. A
  file cell bound to a lambda is registered with the dispatch before its arms are written
  (`_preInitLambdas`); one inside the value (a term's field, a List's element) was registered
  only as the init was generated, after them. It's registered with the dispatch too, as any lambda
  written as a value is (`rustLambdaValue`; src/codegen/rust/program.js, handlers.js), and the init
  writes the address it was given.
- Tests on every target, `functions/lambda_value.test.js`: a term's lambda field in a file cell,
  first and after a write capturing the writer's param (`5`, then `13`); a lambda in a List in a
  file cell (`1`).
- Filed (Exterminate): `a-cell-of-a-list-of-functions-after-another-line-reads-as-a-function-type`
  (a parse error met writing the test; `main` too). Added to
  `erlang-and-rust-a-lambda-held-in-a-class-s-cell-answers-wrong`: a term's lambda in a class's
  cell errors on rust, `main` too.

### Probed

| Shape | `main` rust | branch rust | js, erlang (both) |
|---|---|---|---|
| `h *H = H(fn: () -> 0)`, `h.fn()` (ticket) | `ex: error` | `0` | `0` |
| after `keep!(10)`, `h <- H(fn: () -> n + 3)` | (no answer) | `13` | `13` |
| `fs *List[() -> (Integer)] = [() -> 1]`, `fs[0]` called | `as Integer: got null` | `1` | `1` |
| a class's `bh *H = H(fn: () -> 9)` | `ex: error` | `ex: error` (filed) | `9` |
