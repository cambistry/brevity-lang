---
created: 2026-12-04
after: own-function-calls-are-direct
---
# js should call a lambda and a closure directly where the tree marks it

A step of `optimize-and-or-inline-local-self-call-messages`: the rest of js, after `own-function-calls-are-direct`.

Today: a lambda written in place (`List.map(xs) (x) -> …`, `over`, `filter`, `reduce`, `sort`: one call per element) is an arm of `#dispatch`, not a method, and each call of it is a message to self; so is a closure's call, which carries its construction's captures (`_cap`). A reply in wire form (a typed value, named fields, a List of those) is built as the wire form and read back by its tags.

Expect:
- A lambda and a closure the tree marks direct are generated as direct entries and called so, a closure's captures and its address's `(:fr)` kept.
- A direct call's reply is the in-process value, the same as the wire form read back.
- What the call keeps is notes/local-calls-go-direct-2026-12-31.md's: a lambda that never waits is called plainly, one that may wait is awaited.
- The suite passes with the switch on and off, and the web board's profile is measured both ways.
