---
created: 2026-12-18
---
# Fix: Erlang: a lambda replying its rest param whole doesn't build, and no target tests it

Follow-up of `rust-a-lambda-s-own-rest-param-doesn-t-build` (accepted 2026-12-18): its "Also wanted"
works on its branch but has no test. Filed as test-only; erlang was then seen to fail (below).

Problem:

```brevity
@lam = {
  w = (...a) -> a
  return w(3, "q")
}
@lamBraced = {
  w = (...a) -> { return a }
  return w(4, "r")
}
```

Probed on that branch's rust, right: `re: [3, 'q'], ty: ['Integer', 'Text']` and `re: [4, 'r'], ty:
['Integer', 'Text']`. `main` (2bfac507) wrongly replies `re: 3, ty: []` and `re: 4, ty: 'Integer'`
on rust.

## Expect

- Runtime tests for both, every target, beside `functions/rest_param_whole.test.js`'s (after
  `a-rest-param-replied-whole` and `rust-a-lambda-s-own-rest-param-doesn-t-build` land).
- The reply-shape matrix rows "a call of a lambda replying its rest param" and "a call of a
  braced lambda replying its rest param" pass on every project.

## Seen in the reply-shape report (2026-12-19)

On `main` (e3078268) both rows fail on erlang in every place: "variable 'A' is unbound, did you mean
'A_pos'?" for `wa = (...a) -> a` and `wa = (...a) -> { return a }`. Their named and bound forms were
written refused (the rows lacked `tuple: true`); `run-the-reply-shape-report-s-programs-in-the-suite`
marks them `tuple: true`. Once they pass on every target, their names go in that file's
`HELD_READS`.

## Closed (2026-12-29)

Every program here is a compile error: a rest param takes its type, and no rest param compiles until gathering is built (notes/rest-param-takes-its-type-2026-12-23.md). What a rest holds, and its tests on every target, are `lists-spread-into-and-gather-from-tuples`'s.
