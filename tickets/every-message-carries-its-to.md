---
created: 2026-12-27
---
# Every message should carry its `to`

Split from `the-js-codegen-sends-every-call-by-its-to` (the user, 2026-12-27).

Today: every call carries its `to` (src/call_to.js), and so do a read and a write of an enclosing
actor's cell. Other messages don't, and each codegen finds their address its own way:

- a subscription to another actor's cell (`sub Dep.x`; `heldRemote`, `dependencyNames` in
  `genSubscribeCall`);
- a set on another actor (`Dep.x <- v`; `remoteClass`, `dependencyNames` in `genActorSet`,
  `genActorFieldSet`);
- a sub-service as a value (`Svc.s`, `wireAddress`), and an actor's address as a value
  (`relative`, wire_labels.js `actorAddress`).

## Decide

Expect: not decided. Whether each is a message with a `to` in the tree, as a call is, and its shape.
Close to the addressing design in notes/wire-addresses-and-tags-2026-12-27.md (an address's two
parts) and notes/bare-is-outside-self-2026-12-24.md's open items: settle there first.

Problem: also seen, a class a dependency destructures (`use (Box) = "./svc"`), called bare
(`Box(1)`), gets `op` its member label, not `$new` (src/call_to.js `remote`); no test constructs
one. Expect: `$new`; check it here.

## Then

The places under this ticket in `__tests__/codegen/decides_nothing_allowlist.json` gone, on every
target.
