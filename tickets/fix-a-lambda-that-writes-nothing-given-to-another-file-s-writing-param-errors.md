---
created: 2026-12-30
branch: t/fix-a-lambda-that-writes-nothing-given-to-another-file-s-writing-param-errors
---
# Fix: a lambda that writes nothing, given to another file's writing param, errors

Found working `a-function-an-actor-in-the-file-hands-out-can-t-be-called-back` (2026-12-30), on
`t/a-function-value-reaches-the-function-it-names` (08223cf3a), and noted earlier (2026-12-20) in
`a-lambda-an-instance-hands-out-of-the-file-goes-out-unrooted`.

Problem:

```brevity
\ model/s.bv
@w! = (f () => (Integer)) -> { return f() }
```

```brevity
\ model/m.bv
use S = "/model/s"
@fileWriting! = () : Integer -> S.w!(() -> { return 4 })
```

`fileWriting!` compiles, and replies `ex: { 'fileWriting!': 'error' }` on js and erlang, from the file's
actor and from an instance's function alike. A writing local function (`g!`, writing a cell) passed to
the same param replies (`__tests__/wire/lambda_to_reading_param`).

Expect: one of the two, never a runtime error. The lambda is called and `fileWriting!` replies `4`, a
function that may write taking one that doesn't. Or, if a writing param takes only a writer, the call
is refused as it compiles. Which one is a design decision, unless a note settles it.
