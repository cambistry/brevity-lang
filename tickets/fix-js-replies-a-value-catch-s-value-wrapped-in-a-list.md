---
created: 2026-12-29
branch: t/fix-js-replies-a-value-catch-s-value-wrapped-in-a-list
---
# Fix: js replies a value catch's value wrapped in a list

Problem:

```brevity
@val = (m Integer) -> {
  r Integer = catch #a {
    h = (j Integer) -> j * 10
    if (m > 9) #a(h(1))
    h(m)
  }
  return r
}
```

`val(3)` replies `re: [30], ty: 'Integer'` on js, on `main` (a2e511fa6) and on
`t/a-body-ends-alike-on-every-target`; erlang and rust reply `re: 30`. A reply of one value is
never bracketed (notes/wire-op-args-bracketed-re-collapsed-2026-12-11.md). Found reviewing
`fix-a-catch-s-body-has-less-code-than-a-body-on-every-target`; not narrowed (the lambda, the
value exit, or the bound `catch`).

Expect: `re: 30, ty: 'Integer'` on every target, and `re: 10` for `val(10)`. A runtime test of it,
every target.

## Narrowed (2026-12-29)

It is a local lambda's call taken whole as a value, not the `catch`: `n <- g(m)` with
`g = (j Integer) -> j + 100` writes `[103]` on js with no `catch`; on erlang, `r + n` with `r` the
`catch`'s value fails as it runs ("error"), as does the value of `catch #a { h = …; if (m > 9) #a(h(1)); h(m) }`
used in an operand; bound first (`x = h(m)`) each is right. A body's bind wraps the call in
`BvObject.one`; the `catch`'s value and the write don't. It is
`a-call-isn-t-its-value-as-an-arg-an-operand-or-a-branch`'s (a child of
`a-call-used-as-a-value-is-its-one-value`), and could merge there.


## Done

Commit 4e91e0172 on `t/fix-js-replies-a-value-catch-s-value-wrapped-in-a-list`.

- **On `main` now,** as narrowed:
  - js replies `[30]` and `[10]`, and writes `[103]` for `n <- g(m)`.
  - js and erlang fail `r + 1`.
  - rust is right throughout.
- **Cause:** the front end reads a call in one value's place as its one value, in its type (an `as`, src/as_check.js). Two places counted only a call of the actor's own function:
  - A cell's write (`markCellCalls`) didn't count a call through a local function value.
  - A typed bind's `catch` wasn't a place at all.
  - A slot already counts such calls (`fnValueCall`).
- **Fix** (src/as_check.js `markCellCalls`):
  - A cell's write counts a call through a name holding a function value, as a slot does.
  - Each value a typed bind's `catch` gives, its block's last and each value its own label is given, is read as the bind's one value where it's such a call.
  - The front end decides it, and no codegen changes.
- **Tests:**
  - `keywords/catch_of_a_local_call.test.js`, on every target: the block's value, the label's, the bind as an operand, and the write.
  - `front/functions/local_call_as_one_value.front.test.js`: the write's value and both exits read `as Integer`.

### Probed

| Case | js | erlang | rust |
|---|---|---|---|
| `val(3)`, `val(10)`, main / branch | `[30]`, `[10]` / 30, 10 | 30, 10 | 30, 10 |
| `wr(3)` (`n <- g(m)`), main / branch | `[103]` / 103 | 103 | 103 |
| `op(3)` (`r + 1`), main / branch | error / 31 | error / 31 | 31 |
| tests: the new test on 4 targets; front; js; erlang; rust | 16; 6051; 5140; 5140; 5140 passed, shuffled | | |
