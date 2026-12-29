---
created: 2026-12-10
---
# Opre: an address should lead with `&`, not `#<…>`

Design: `notes/opre-addresses-lead-with-ampersand-2026-12-10.md` (the user, 2026-12-10).

Today: an address is written `#<…>`, and text that holds one is escaped. Every slot is tagged, so
the tag already says address or text.

Expect: on the wire an address is a string leading with `&` (`&main:Box:1`, `&:x`, `&:`), running to
the string's end. The escape layer goes (`\#<`, `\>`, `\\`, `bv_text_esc_` / `bv_text_unesc_` and
their js and rust kin). A text leading with `&` keeps its text tag; an untagged string leading with
`&` is malformed.

Work:

- Every scan of a value for `#<` becomes a walk of the value alongside its tag, as
  `bv_text_out_` walks: erlang's `bv_under_payload_` / `bv_under_bracketed_` (which re-root a
  `#<…>` anywhere in any string), `bv_bracketed_`, `bv_any_bracketed_` on `ty` (a `&` in `ty` is
  a type, `&Text`), and their js and rust kin.
- Every target's encoder, decoder and routing; opre (`opre/opre.mjs`) and the board's
  dependency on it (`kanban/bv`, `~/code/kulakanban`'s copy).
- Tests: about 1,826 `#<` in 148 test files, 55 `\#<`; src about 362.
- `from` and `to` stay bare.

Not here: the scalar-tag cull (`opre-untagged-scalars-2026-12-09.md`), nor the name of Opre's
text type in `ty`.
