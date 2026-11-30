---
created: 2026-11-29
---
# An actor takes replies addressed to its scopes

Spec: `notes/from-names-the-sending-scope-2026-11-29.md`, "Replies". Part 2 of
`spec-change-from-names-the-calling-scope-won-t-do`; before parts 3 and 4.

A reply's `to` is its request's `from`. Once requests carry their scope, replies arrive addressed
to `:fn`, `:fn:@0`, `:#fn`, `:Class:~new`, `:Class:ID:fn` and nested forms. Want: each reaches the
code waiting on it, matched by `id`, on js, rust and erlang, and through `opre/host.mjs` and the
test relays (the outermost hop prefixes a relative multi-token `from`). The published-actor router
doesn't claim a reply to a function scope. A reply to `:Class:~new` goes to the class, which
matches its constructions in progress by `id`.
