---
created: 2026-12-20
---
# A class's writing local function given to the file's function should be tested

Follow-up of `a-class-s-writing-lambda-given-to-the-file-s-function-errors` and
`a-body-s-writing-local-function-passed-by-reference` (both in Review, 2026-12-20). The first roots
a class's function values going up, `&g` included; the second lets `&g!` of a body's function pass.

Today: neither branch has the other, so `&g!` in a class's handler, given to the file's `run!`, is
tested by neither.

Expect, once both have landed: a test in `__tests__/functions/class_fn_value_to_the_file.test.js`:

```brevity
@go! = () : Integer -> {
  g! = () -> {
    k <- 5
    return 6
  }
  return run!(&g!)
}
```

It stands in `K`, replying `6`, then `kv` `5`, on every target.
