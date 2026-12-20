---
created: 2026-12-20
---
# Fix: a lambda an instance hands out of the file goes out unrooted

Found probing `a-lambda-passed-to-another-actor-is-refused-by-a-reading-param` (2026-12-20). On
`main` (81e3ba5e3) and that branch alike.

```brevity
\ model/s.bv
@f = (f () -> (Integer)) -> { return f() }
@w! = (f () => (Integer)) -> { return f() }
```

```brevity
\ model/m.bv
use S = "/model/s"

K = () -> *{
  @k = () : Integer -> S.f(() -> 9)
}
kk = K()
@inClass = () : Integer -> kk.k()
```

Problem: the instance's request goes out with its `fr` at its root path (`:~K:1:k`), but the
lambda in its args unrooted, `#<:k:@0>`, an address of the file's, not the instance's
(notes/addresses-are-rooted-at-the-file-2026-12-19.md). `s`'s call back lands on whatever the
file answers there:

| target | `inClass` (with that branch) |
|---|---|
| js | `re: 2`, another lambda of the file's (`@0` arm) |
| erlang | `ex: { inClass: "error" }` |
| rust | `re: 1` |

On `main`, `S.w!(() -> { return 9 })` from the same instance goes out as `#<:k!:@0>` and errors
on js; a reading param refuses it there before calling back (no writes claim).

Expected: the lambda goes out at the instance's root path (`#<:~K:1:k:@0>`), as its `fr` does and
as an instance's function value replied is (`194c8282a`, `_fromChild`), so the call back reaches
it: `re: 9` on every target, with an opre test.
