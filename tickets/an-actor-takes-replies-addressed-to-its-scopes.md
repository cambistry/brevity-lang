---
created: 2026-11-29
---
# An actor takes replies addressed to its scopes

Spec: `notes/from-names-the-sending-scope-2026-11-29.md`, "Replies". Part 2 of
`spec-change-from-names-the-calling-scope-won-t-do`; before parts 3 and 4.

A reply's `to` is its request's `from`. Once requests carry their scope, replies arrive addressed
to `:fn`, `:fn:@0`, `:#fn`, `:Class:ID`, `:Class:ID:fn` and nested forms. Want: each reaches the
code waiting on it, matched by `id`, on js, rust and erlang, and through `opre/host.mjs` and the
test relays (the outermost hop prefixes a relative multi-token `from`). The published-actor router
doesn't claim a reply to a function scope. A reply to an instance under construction
(`:Class:ID`) reaches its constructor.

## Done (2026-11-29)

- An actor matches a reply by its id whatever scope its `to` names: `:g`, `:#h`, a lambda's
  `:l:@0`, and `:Box:1:get` in a published instance, on js, erlang and rust. That held already;
  `__tests__/cam/reply_to_scope.test.js` (every target) pins it.
- rust: a typed bind of a call on another actor in an `over` body took the reply's raw `Value`
  (a compile error); it takes the reply's one value in the bind's type, as a handler does.
- opre (`opre/host.mjs`): a relative `from` (`:waiting`) goes under the sender's file on the way
  out, and a reply to `<file>:waiting` is delivered to that actor as `:waiting`
  (`__tests__/opre/messaging`, `relay.mjs`). The test network already resolved a relative `from`
  under its sender (`_opreResolve`).
- Not here: `:Class:ID` during construction, and a class's relayed calls answering at their own
  ids, are part 4 (`a-class-s-calls-come-from-its-construction-or-its-instance`).
