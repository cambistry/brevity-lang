---
created: 2026-12-06
commit: https://github.com/cambistry/brevity-lang/compare/main...t/an-object-reply-s-named-values-read-as-positionals-on-erlang-and-rust
---
# Fix: a remote reply that is an Object reads its named values as positionals (erlang, rust)

Found reworking `a-null-field-goes-on-the-wire-as-null` (it blocks that ticket's test). A reply
that is an Object with named values, `re: [null, 2, { k: null }]` with `ty: ['null', 'Integer',
{ k: 'null' }]`, bound on erlang or rust (`o Object = Svc.get()`), is held as the wire's list:
`Object.has(o, "k")` is false there, as it would be for `k: 3`. js keeps the reply's tags with it
(`_ty`, BvObject.pack), so it's true.

By `notes/object-model-2026-12-02.md` a receiver unpacks by the message's `ty`: its last tag a
map means its last value is the named part. Erlang drops the tags in `await_response_` →
`bv_self_reply_` / `bv_named_reply_` (only a named-only reply is read as named; an own call's
`self_send` splits by them with `bv_object_tagged`). Rust likewise.

Done when, on js, erlang and rust, the `an Object holding null, sent and received` tests in
`__tests__/core_types/object_has.test.js` (on branch `t/a-null-field-goes-on-the-wire-as-null`)
pass, and a test with a non-null named field (`k: 3`) beside them.
