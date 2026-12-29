---
created: 2026-12-20
---
# Fix: a lambda an instance hands out of the file goes out unrooted

Found probing `a-lambda-passed-to-another-actor-is-refused-by-a-reading-param` (2026-12-20). On
`main` (81e3ba5e3) and that branch alike.

Problem:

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

The instance's request goes out with its `fr` at its root path (`:~K:1:k`), but the lambda in its
args unrooted, `#<:k:@0>`, an address of the file's, not the instance's
(notes/addresses-are-rooted-at-the-file-2026-12-19.md). `s`'s call back lands on whatever the file
answers there:

| target | `inClass` (with that branch) |
|---|---|
| js | `re: 2`, another lambda of the file's (`@0` arm) |
| erlang | `ex: { inClass: "error" }` |
| rust | `re: 1` |

On `main`, `S.w!(() -> { return 9 })` from the same instance goes out as `#<:k!:@0>` and errors
on js; a reading param refuses it there before calling back (no writes claim).

Expect: the lambda goes out at the instance's root path (`#<:~K:1:k:@0>`), as its `fr` does and as
an instance's function value replied is (`194c8282a`, `_fromChild`), so the call back reaches it:
`re: 9` on every target, with an opre test.

## Blocked

Waits on `a-request-to-an-instance-s-function-value-runs-the-file-s-lambda` (itself waiting on
`an-instance-s-function-value-replied-out-of-the-file-is-text-on-erlang-and-rust`). Rooting the
lambda as it leaves is half the fix; the other half is `s`'s call back, a request from outside to
`:~K:1:k:@0`, reaching the instance. On `main` nothing routes it there (js: `#_fnOut` skips `@`
addresses, and the instance route in `_receive` takes only replies); that branch adds the route on
every target (`_rootedHeld`, `bv_route_held_/3`, `bv_rooted_request`), a lambda's address admitted.

Found so far (js): an instance's outgoing request goes up through `#out` to the file actor
(`#outer._receive`, `fr: '__child'`, `#_lift`). The lambda in its args can be rooted there as
`_fromChild` roots a reply's (`this._rootPath()` + its own address, when `_armOf` names it).

Next, once that ticket lands: root the args on each target (js `#out`; erlang and rust where a
child's request goes out), then the opre test in the ticket (`re: 9` on every target, `k` and
`w!`), the probe and readying. No code on `t/a-lambda-an-instance-hands-out-of-the-file-goes-out-unrooted` yet.

## Closed (2026-12-29)

Merged into `a-function-an-actor-in-the-file-hands-out-can-t-be-called-back`.
