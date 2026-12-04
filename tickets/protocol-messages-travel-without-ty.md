---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/ced2162923878cc9d45abb395ffe0f71cac59379
---
# Decide: do protocol messages carry `ty`?

From `find-op-and-re-that-travel-without-ty`; rule in notes/untyped-messages-are-suspect-2026-11-27.md.
Runtime protocol messages carry args or values with no `ty`:

- `$extend`'s record: 51 expected sends (`classes/layers_remote.test.js:94`, `extend_remote.test.js:52`,
  `extension_doc.test.js:228`, `layers_remote_block.test.js:53`). Rust and erlang say so on purpose
  ("`$extend`'s table is data, untyped, as the note writes it"), as for any message with `as`.
- Acks and captures: `marshal/hydrate.test.js:15` (`['hydrate']`, 6 such), `marshal/capture.test.js:74`.
- The host file service's replies: `opre/files/files.test.js:48,57,63,65,70`.
- A template element's `$new` to a host (7 sends, `xml/class_reactive_hole.test.js:44`,
  `xml/service_agnostic_template.test.js:42`): the host declares `args: ['Anything']`.
- `$get` of an unknown label replies `[null]` (`cam_test/get.test.js:76`).

Decide: are protocol records and `as` messages exempt from the rule, or tagged like any message
(their shapes are fixed, so a tag is knowable)? Then fix the rest per the answer.

## Decision (2026-12-01, the user)

Protocol records are exempt: `$extend`'s record, the hydrate and capture acks, and a delegated
(`as`) message stay untyped, as data. Write the exemption into
`notes/untyped-messages-are-suspect-2026-11-27.md`. Everything else here is under the rule and
gets `ty`: the host file service's replies, a template element's `$new` args, `$get` of an
unknown label.

## Decision: an element's `$new` (2026-12-03, the user)

Its arg's `ty` gives each value its own type: a child or attribute that is Text is `'Text'`, a
hole is its function's signature, a nested element is the host's class it was made as. The
`children` list is typed per position, one type per child, as an arg list is:

```
{ op: [[{ children: ['hi ', '#<:@0>', '#<HTML:span:3>'], class: 'x' }], '$new'],
  ty: [[{ children: ['Text', ['%f', { re: ['Text'], writes: false }], 'HTML:span'], class: 'Text' }]],
  to: 'HTML:div' }
```

A Text child is escaped on the wire by its type, so a Text and an address are told apart.

## Progress

Done on `t/protocol-messages-travel-without-ty`: the exemption, in
`notes/untyped-messages-are-suspect-2026-11-27.md`; `$get` of an unknown label replies
`re: [null], ty: ['null']` on js, erlang and rust. The File replies in `opre/files/files.test.js`
are the app's untyped binds: `an-untyped-bind-of-a-call-takes-its-known-type`. Tagging such
replies by their values was tried and dropped: in js an address and a Text are both strings.
