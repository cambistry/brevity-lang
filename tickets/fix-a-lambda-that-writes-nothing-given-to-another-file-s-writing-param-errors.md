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

## Done

Commit e20955cc6 on `t/fix-a-lambda-that-writes-nothing-given-to-another-file-s-writing-param-errors`.

- **Decided by the code, not a design call:** in one file, a lambda that writes nothing given to a writing param replies `4` on every target, and the compiler refuses the other direction ("'f' takes a read-only function here, but '&g!' writes"). So a function that may write takes one that doesn't; across files it should too.
- **Cause:** the other actor's handler matches its arg by tag. Every runtime fit a function's tag by exact equality, and the lambda's `writes: false` isn't the param's `writes: true`, so the message was `unhandled`. The ticket named js and erlang, but rust failed too.
- **Fix:** each runtime's function-tag fit (js `_matchTypes`'s `memberOf`, erlang `bv_fn_tag_fits_`, rust `tag_matches`) takes a signature that writes nothing where one that may write is expected, each signature else the same.
- **Tests:** `wire/lambda_to_reading_param` gains the ticket's lambda and a reading local function given by name, each to `w!`, on every target.
- **Not probed:** an instance's function given the same way. The fix is in the fit, whatever sends the value.

### Probed

| Case | js | erlang | rust |
|---|---|---|---|
| `S.w!(() -> { return 4 })`, main / branch | error / 4 | error / 4 | error / 4 |
| `S.w!(&g)`, `g = () -> 9`, main / branch | error / 9 | error / 9 | error / 9 |
| a writing local `g!` to `w!` (the existing case), main and branch | 4 | 4 | 4 |
| in one file, `w!(() -> { return 4 })` (main) | 4 | 4 | 4 |
| a writer `&g!` to the reading `S.f` (branch) | refused | refused | not probed |
| tests: wire; js; erlang; rust | 278; 5136; 5136; 5136 passed, shuffled but wire | | |
