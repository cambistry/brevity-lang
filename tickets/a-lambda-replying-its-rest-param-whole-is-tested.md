---
created: 2026-12-18
---
# A lambda replying its rest param whole is tested

Follow-up of `rust-a-lambda-s-own-rest-param-doesn-t-build` (accepted 2026-12-18): its "Also
wanted" works on its branch but has no test. Test-only.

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

Probed on that branch's rust: `re: [3, 'q'], ty: ['Integer', 'Text']` and `re: [4, 'r'], ty:
['Integer', 'Text']`. `main` (2bfac507) replies `re: 3, ty: []` and `re: 4, ty: 'Integer'` on rust.

## Want

- Runtime tests for both, every target, beside `functions/rest_param_whole.test.js`'s (after
  `a-rest-param-replied-whole` and `rust-a-lambda-s-own-rest-param-doesn-t-build` land).
- The reply-shape matrix rows "a call of a lambda replying its rest param" and "a call of a
  braced lambda replying its rest param" pass on every project.
