---
created: 2026-11-14
---
# Spec change: `from` names the sending scope, and a reply flips `from` and `to`

Spec: `notes/from-names-the-sending-scope-2026-11-29.md` (decided 2026-11-29; supersedes the
2026-11-14 proposal). Element provenance built on it: `notes/creator-from-calling-scope-2026-11-26.md`.

## The work, in order

1. `a-reply-s-from-is-the-to-it-answered`: every reply's `from` is the request's `to`.
2. `an-actor-takes-replies-addressed-to-its-scopes`: a reply to `:fn`, `:fn:@0`, `:#fn`,
   `:Class:ID` or `:Class:ID:fn` reaches the code waiting on it. Needed before any request
   carries a scope.
3. `a-function-s-calls-come-from-the-function`: requests from a function or lambda carry its
   scope (file actors and singletons).
4. `a-class-s-calls-come-from-its-construction-or-its-instance`: the ID made when `new` is
   called, construction from `:Class:ID` (`:Sub:ID` for a subclass), `:Class:ID:fn` after, nested
   scopes inside an instance; replaces the file actor's renumbering of a class's relayed calls.

## Size (counted 2026-11-29)

- Send sites: js ~80 (`#send`, `#sendNew`, `#sendRef`, `#childSend`, `#out`, `#binding.post`,
  replies included), rust ~50 (`binding.send`, `bv_send`), erlang ~45 (`io:put_chars(json_encode …`).
- Tests: ~334 expectations of an outgoing request in 41 files; 156 use `objectContaining`, 35
  already assert a `from`, so ~140 exact ones change in 3 and 4. Relays that compute `from` in the
  helpers and `opre/host.mjs` change in 2.

## Settled

- A layer's callbacks during construction (the user, 2026-11-29): an instance's ID is made when
  `new` is called, and its construction sends from `:Class:ID`, so `as` names it.

Related: `subscription-updates-name-their-sender` (queued) is the subscription case of 1, plus
erlang's missing update; `fix-reactive-interpolation-in-a-self-as-element-clause` (parked) names
a hole by the instance's address and relays erlang's element through `bv_outer_call_`, which 4
reworks.
