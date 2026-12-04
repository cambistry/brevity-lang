---
created: 2026-11-30
commit: https://github.com/cambistry/brevity-lang/commit/69331b4a18048f5770ed4b5882f85b6eb25b6c9f
---
# Fix: a service function called in a cell's initializer is sent as `$new`

Found in `take-eval-off-document-make-arbitrary-js-an-explicit-grant`.

```brevity
use :double = Math
r Integer = double(2)
```

with `Math`'s document `{ public: { double: [{ args: ['Integer'], re: ['Integer'] }] } }`.

Today (js): the call is sent as a construction, `#sendNew([2n], "double", …)`, and `r` holds
the address its reply names. In a function body the same call is a request
(`#send([[2n], "double"], "Math", …)`).

Want: a call to a service's function is a request wherever it's written, a cell's initializer
included. Every target, with a test.
