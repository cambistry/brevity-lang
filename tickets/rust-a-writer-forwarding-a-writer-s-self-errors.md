---
created: 2026-12-24
---
# Fix: Rust: a writer forwarding a writer's self errors

From `one-answer-to-what-a-call-replies`' review (2026-12-24); on `main` too.

Problem:

```brevity
n *Integer = 0
@inc! = {
  n <- n + 1
  return self
}
@viaInc! = { return @inc!() }
```

`viaInc!`: js and erlang `re: "#<:>", ty: "*"`, rightly; rust `ex: error`. `inc!` alone replies
`#<:>` on every target. A call forwarding a reply that may be the actor itself is marked
`repliesSelf` by the typer (src/typing.js, that ticket); rust's forward of it doesn't reply the
actor.

Expect: rust replies as js and erlang do.

## Closed (2026-12-29)

Merged into `rust-a-call-on-a-replied-actor-or-a-writer-s-self-fails`.
