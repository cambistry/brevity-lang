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

## Decision: a lambda's address is fully qualified

A lambda sends from its own address, under its enclosing scope, numbered in source order within
that scope: `:g:@0`, `:g:@1`. A local named function is `:g:h`. This includes inline bodies (`over`,
`reduce`, `if` blocks), even though they're compiled inline and aren't callable, because a lambda
can open addressable scopes of its own. A lambda at the actor level is `:@0`.

Lambdas passed as values are callable today at a flat `:@N`, numbered across the actor. Their
`from` is still the qualified address. A reply is matched by `id`, so it arrives either way.
Giving their callable address the same name is `a-lambda-is-callable-at-its-qualified-address`.
