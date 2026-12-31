---
created: 2026-12-21
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-subscription-to-a-local-closure-is-not-replayed-when-a-cell-it-reads-changes
---
# Fix: a subscription to a local closure is not replayed when a cell it reads changes

Found probing `closures-from-one-site-share-their-captures` (2026-12-21). On `main` (af01473c2)
and that branch alike, js, erlang and rust.

Problem:

```brevity
c *Integer = 100
@mk = (n Integer) -> {
  g = () -> n + c
  return &g
}
@bump. = (v Integer) -> { c <- v }
```

`mk(1)` replies the closure; a `$sub` to its address answers `101` (on the branch, at
`:mk:g:1`; on `main`, at `:mk:g`). Then `bump.(200)`: no replay comes. A file lambda that reads a
cell is replayed (`closure_subscribe_interop.test.js`, `:@0`); a local function's isn't.

Expect: a subscription to a local closure's address is replayed when a cell it reads is written, as
a file lambda's is, on every target; a runtime test.

## Done

On `t/a-subscription-and-a-relay-reach-their-subscriber`, commit a984714bc.

- The front end settles what a write to each cell replays: `replays` on each actor
  (src/captures.js `lowerReplays`), from each replying function's `cellReads`, its own and
  inherited, and each function value's (a Function node gets `cellReads` too), by its arm's op.
  A silent function or function value (`h.`) replays nothing.
- Every target reads it (`replaysAfter`, src/codegen/ref_captures.js), in place of each
  codegen's own loop over the functions: js, erlang (both maps), rust (program and handlers).
- A `$sub` to a closure's construction (`:mk:g:1`) keeps that construction; each replay runs the
  arm with it, so its captures are its own: js `cap`/`_cap`, erlang `bv_sub_cap_`, rust
  `BvSub.cap`.
- A constructor clause's actor, rebuilt in each codegen from a fixed field list, carries
  `replays` along.
- Tests: `__tests__/functions/local_closure_subscribe.test.js` (every target);
  `cell_reads.front.test.js` (an actor's `replays`); the contract's `Actor.replays` and
  `Function.cellReads`; `captures` and `call_replies` front tests show a function value's reads.

### Probed

| What | Result |
|---|---|
| `local_closure_subscribe` without the src change, js and erlang | fails on both |
| with it, js, erlang, rust, browser | 4 passed |
| front project | 5998 passed |
| js project | 5103 passed |

Not done: each codegen still rebuilds a constructor clause's actor from a fixed field list
(`AST.actor(name, { ...fn.actorDef })`), dropping any lowered field it doesn't name; `replays` is
carried by hand.
