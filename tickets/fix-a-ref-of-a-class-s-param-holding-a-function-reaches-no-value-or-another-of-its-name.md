---
created: 2026-12-30
branch: t/fix-a-ref-of-a-class-s-param-holding-a-function-reaches-no-value-or-another-of-its-name
---
# Fix: a `&` of a class's param holding a function reaches no value, or another of its name

Found reviewing `a-call-through-a-function-param-reaches-another-name-than-the-param-s` (2026-12-30); `main` 45ea535e2 has it.

Problem: `&` of a class's construction param that holds a function fails, and where the file has a
function of the param's name, reaches that function.

```brevity
apply = (h (Integer) -> (Integer), n Integer) -> h(n)
double = (n Integer) -> n * 2
tr = (n Integer) -> n * 10
B2 = (g (Integer) -> (Integer)) -> *{ @p = { return apply(&g, 3) } }
B = (double (Integer) -> (Integer)) -> *{ @p = { return apply(&double, 3) } }
```

| | js | erlang | rust |
|---|---|---|---|
| `B2(&tr).p()` | an error | 30 | doesn't build: "cannot find value `g`" |
| `B(&tr).p()` | an error | an error (sent to `#<…:~double>`) | an error |

## Expect

Both reply 30 on every target: a `&name` reaches the binding in scope, the param's (`FnRef.reaches`).

Tests: a runtime test of each on every target.

## Done

Commit 9285f9779 on `t/fix-a-ref-of-a-class-s-param-holding-a-function-reaches-no-value-or-another-of-its-name`.

- **Cause:** the front end already decides it: the `FnRef` gets `reaches: "value"` and `read`, the param's read (src/names.js). The codegens didn't follow it. js and rust emitted the bare name (`ssaResolve`), and js, erlang and rust took a ref whose name matched one of the file's own functions as that function.
- **Fix:** each codegen's `FnRef` value generates its `read` when it `reaches` a value. The own-function paths for a List's function (rust's map and reduce, erlang's reply shape) require `reaches === 'function'`. This takes the front end's decision and adds none per target.
- **Tests:** `functions/ref_of_a_class_param.test.js`: `&g` 30, `&double` shadowing the file's `double` 30, and `List.map([1, 2], &double)` [10, 20], on every target.

### Probed

| Case | js | erlang | rust |
|---|---|---|---|
| `B2(&tr).p()`, `B(&tr).p()`, before the fix (the markup branch, main but for a validate.js check) | error; error | not probed | not probed |
| same, on the branch | 30; 30 | 30; 30 | 30; 30 |
| `List.map([1, 2], &double)` in `B`, before the List-path gate | [10, 20] | [10, 20] | [2, 4], the file's `double` |
| same, after | [10, 20] | [10, 20] | [10, 20] |
| `reduce` with `&add` | not probed: `reduce` takes a lambda there, not a `&` | | |
| tests: the new test on 4 targets; js; erlang; rust | 12; 5139; 5139; 5139 passed, shuffled | | |
