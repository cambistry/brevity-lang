---
created: 2026-12-20
---
# Decide: when a closure construction's captures are dropped

Follow-up of `closures-from-one-site-share-their-captures` (decision 2026-12-19: "When a
construction's captures are dropped is a follow-up").

Today: each construction of a closure that captures is its own: its site's path and an id in its
address (`#<:make!:g:1>`), its captures kept under it by the actor that made it (js `#_caps`, erlang
`{bv_caps_, Key}` in the process dictionary, rust `__caps<path>:<id>` in the actor's state). Nothing
removes a set: an actor making closures in a loop keeps every construction's captures for as long as
it lives, and rust's go out with its state.

Expect: a dropped construction's call is refused as a call of an unknown function value is, with a
test. When a set is dropped isn't decided.

Decide: when a set is dropped: when no value holding the address is left (reference tracking, as
`any-actor-should-be-deallocated-when-it-has-no-references` needs), at a bound (oldest first), or
never for an address that left the actor.
