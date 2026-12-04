---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/e92ff6eaf3cbb15cb90f0faf34e02355c62eee05
---
# An op with args and no `ty` should be refused, by every receiver

Split from `an-object-is-unpacked-by-its-shape-or-ty`. Decided (the user, 2026-12-02): "An op with
args and no ty is malformed opre. Needs to be fixed from that end. The language itself should
actually reject the message." (`notes/untyped-messages-are-suspect-2026-11-27.md`.)

Today a receiver refuses an untagged op with args (`ex: schema_required`) only from outside:
messages `from` `__self`, `__parent`, `__inner` and `__test` skip the check, and many of them are
untagged. Their receivers then find the named part by looking at the values (`pack`'s guesses:
a trailing plain object is named unless it holds `__type`, is an actor, a List cell, a Decimal or
a packed Object).

The untagged senders found so far (JS; Erlang and Rust have their counterparts):
- an own call, `#selfSend([[args], "~f"])` (src/codegen/javascript/expressions.js, the self-send
  in `genExpr`'s call case), and in a class block `#_ctxSend`;
- a function value or lambda called through a self-send, `#selfSend([BvObject.args(_s), label])`
  (`genLambdaAwareFnArg`, `FnRef` values, a call through a value);
- replies sent in process with no `ty`, read back with `BvObject.one(BvObject.pack(re))`;
- Erlang `self_send/2` (calls `handle_op` with `#{}` for the message), Rust `self_send`.

Removing the guesses from JS `BvObject.pack` fails 113 JS tests in 30 files; those failures map
the untagged sites.

Want:
- Every op with args carries `ty`, and every reply carrying values carries `ty`, on every
  target, in process too. A self-send knows whether its last arg is the named bag at compile time
  (a `NamedArgsBag`), and tags its values as made (`_bvTyOf` never gives a map, so a trailing map
  of tags is the named part).
- A receiver refuses an op with args and no `ty` from anyone, as it does from outside today.
  An untyped message is never unpacked: there is no fallback reading (the user, 2026-12-02).
- A reply carrying values and no `ty` is treated the same way: refused, failing where it's read
  (the user, 2026-12-02).
- `pack` unpacks by `ty` only: the guesses go (JS `BvObject.pack`, Erlang `bv_object_pack`, Rust
  `BvObject::pack`).

Done when: the guesses are gone from all three targets, a test sends an untagged op with args
from in process and from outside and gets it refused, and the full suite is green.
