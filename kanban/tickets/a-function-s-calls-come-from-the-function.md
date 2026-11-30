---
created: 2026-11-29
---
# A function's calls come from the function

Spec: `notes/from-names-the-sending-scope-2026-11-29.md`, "Requests". Part 3 of
`spec-change-from-names-the-calling-scope-won-t-do`; after part 2.

Want: a request sent by a function carries the function's address in `from` (`:template`,
`:~helper`, `:#panel`), a lambda's its own (`:template:@0`, `{{ }}` holes and `over` bodies
included), and an actor's own code the actor (`:` left out, `:Actor` for a singleton's block).
A class block's function run for an inheriting actor sends as that actor's (`:Q:fn`). Forwarding
doesn't re-scope. All intrinsics too ($get, $set, $new, $sub, …). js, rust, erlang.
