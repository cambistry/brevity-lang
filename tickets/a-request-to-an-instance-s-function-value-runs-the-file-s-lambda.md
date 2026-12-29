---
created: 2026-12-20
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-request-to-an-instance-s-function-value-runs-the-file-s-lambda
---
# Fix: a request to an instance's function value runs the file's lambda of that name

Found probing `a-group-s-address-from-outside-is-unhandled` (2026-12-20). On `main` (81e3ba5e3) and
that branch alike, on js, erlang and rust.

Problem:

```brevity
@lam = { g = (k Integer) -> k + 1; return &g }
Box = () -> *{
  @mk = {
    g = ((x Integer) -> x + 10, else -> 0)
    return &g
  }
}
b = Box()
@boxed = { return b.mk() }
```

On js, `boxed` replies `#<:~Box:1:mk:@0>`. A request to it from outside,
`{ op: { '@0': 5 }, ty: 'Integer', to: ':~Box:1:mk:@0', fr: 't' }`, replies `re: 6` on every
target: `@lam`'s `g` (`5 + 1`), the file's own `@0` arm, never the instance's overload (`15`).
The request isn't routed into `b`; the file answers its op by name.

Related: `a-lambda-an-instance-hands-out-of-the-file-goes-out-unrooted` (the address handed out),
`an-instance-s-function-value-replied-out-of-the-file-is-text-on-erlang-and-rust`.

Expect: a request to an instance's function value, at its root path, reaches that function in the
instance (`15` above), with a test on every target; one to an address nothing answers is unhandled,
never another function's.

## Blocked

Waits on `an-instance-s-function-value-replied-out-of-the-file-is-text-on-erlang-and-rust`: the
test hands each address out first (`@boxed`, `@boxF`, `@aH`), as an outside caller learns it, and
on erlang and rust `@boxed` replies `\#<…>` as Text (rust unrooted too), so the test is red there
until that lands. Once it has: `git rebase main`, run the test on every target.

Done on `t/a-request-to-an-instance-s-function-value-runs-the-file-s-lambda` (WIP commit):

- Test `__tests__/cam/rooted_requests.test.js`: a request from outside to `:~Box:1:mk:@0` (an
  instance's overload, 15, never the file's `@0`), `:~Box:1:~f` (beside a file `f`), `:~A:~h`;
  and `:~Box:1:nope:@0` unhandled, `fr` the address.
- The rule, the same on each target: a request at a root path naming an actor in the file is a
  call there, admitted to a lambda's address or to a function whose value has left the file
  (`#_fnOut`, `bv_fn_out_`, `fn_out`, as functions-as-values has it); any other naming that actor
  is unhandled.
- js (`classes.js`): `_rootedHeld` (factored out of `_callRooted`); the file actor's route, called
  in as `__parent` and the reply readdressed; the `#_fnOut` rewrite skips an address under an
  actor of ours.
- erlang: `bv_route_held_/3` and `bv_rooted_held_` (published, else by root path), the admitted
  request marked `_bv_fn`, which a class's wire entry runs as `__parent` (`bv_wire_from_`).
- rust: `bv_rooted_request` before dispatch, calling in as `__loop`; `bv_tags_out` lets a
  function's arm tag its reply for `__loop` as for the wire.
- With the hand-out steps loosened (scratch copy, not committed), it passes on js, erlang and
  rust. The shipped test passes on js; browser not run since.

Next: the rebase, the full run, the review probe and `### Probed` table, readying.

## Closed (2026-12-29)

Merged into `a-function-an-actor-in-the-file-hands-out-can-t-be-called-back`. Its branch `t/a-request-to-an-instance-s-function-value-runs-the-file-s-lambda` is kept until
that ticket lands: don't delete it.
