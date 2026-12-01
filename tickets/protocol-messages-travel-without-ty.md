---
created: 2026-12-01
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
