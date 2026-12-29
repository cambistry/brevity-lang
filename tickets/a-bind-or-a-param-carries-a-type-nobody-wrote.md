---
created: 2026-12-29
---
# Fix: a bind or a param carries a type nobody wrote

Problem: a written `Actor` param is narrowed to the class it's given: `b` here is typed `Box`.

```brevity
Box = (n Integer) -> *{ @who = { return n } }
@pass = {
  bs = [Box(1), Box(2)]
  return List.map(bs, (b Actor) -> b.who())
}
```

Problem: `a` and `k` here are marked `declared`, though nothing wrote their types.

```brevity
two = () -> { return 1, k: "a" }
@go = {
  a, :k = two()
  return a, k: k
}
```

## Expect

1. **A written type is the slot's type, whatever it's given.** `b` is an `Actor`, `b.who()` an `Actor`'s
   call, with what follows; to treat it as a `Box`, write `(b Box)`, or `(b as Box)` to check as it runs.
   - The hints (src/typing.js, `lambdaReply` and `arg`: `p.typeEnc === undefined || p.typeEnc === 'Actor'`)
     apply to an untyped param only.
   - An untyped param no callee types is refused where it's written.
   - Name each generated difference, as `ty-is-the-one-type-field`'s gate did.
2. **`declared` stands only where the source wrote a type** (src/tree_contract.js). `typedAssign`
   (src/as_check.js) marks every bind it writes `declared: true`, the checks' own (`asraw1_r`) and a
   destructure's items included: it marks `typeInferred` unless a type was written, and what reads
   `declared` to mean "typed" reads `typedBind`.

Tests: `front` tests of `b`'s type, of the refused untyped param, and of the binds' print; the bind test
pinning the wrong print ("a bind the checks write") corrected.

## Decision (2026-12-29)

Expect 2's remedy (`typeInferred`, read through `typedBind`) predates 1edd4c627, "Every bind takes one
path" (2026-12-24), which removed `typedBind`: a bind's type is its binding's `ty`, and `declared` says
only that it was written, so an actor is asked for it (`$as`). The newest landed decision stands: a bind
whose type nothing wrote (a destructure's item, the checks' own binds) isn't marked `declared`, and no
`typedBind` comes back.

## Merged from

- `a-written-param-type-is-never-narrowed`
- `declared-marks-only-a-written-type-on-the-checks-binds`

Each holds its own history, probes and send-backs. What is listed above was rechecked on `main`
(22b94877c, 2026-12-29).
