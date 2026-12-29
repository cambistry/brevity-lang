---
created: 2026-12-24
---
# Fix: a name that may hold an actor, by a union or a cell, isn't asked

Follow-up of `a-typed-bind-of-a-held-actor-is-lowered-once`.

Problem: `as_check`'s `holderOf` asks the actor for `n T = c` when `c`'s type is an actor's
('actor'), and asks-or-checks when it's `Anything` and `c` a local ('either'). Two holders it leaves
a value, as main does:

- `c` typed a union with an actor member (`o One | null = …`, `w Integer = o`): neither asked nor
  checked by `holderOf`; it falls to the value path.
- a cell typed `Anything` holding an actor (`c *Anything`, `w Integer = c`): 'either' is given to a
  local only, since rust's `rustAskAs` reaches the value by its local's name.

Expect: each is asked when the value is an actor at run time, else checked, on every target.

## Work

- `holderOf`: a union with a member that may be an actor gives 'either'; a cell read too.
- Each target's 'either' reaches the value whatever holds it: rust through `genRustExpr` (a cell's
  `self.refs`/`self.state`), and an in-process instance (`bv_inst_ref`) as well as an address.
- A runtime test on every target for each, in `__tests__/types/held_actor_as.test.js`.

## Closed (2026-12-29)

Merged into `a-held-actor-isn-t-asked-for-the-type-wanted`.
