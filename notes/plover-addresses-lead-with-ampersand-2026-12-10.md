# Plover: an address leads with `&` — 2026-12-10

Decided with the user, 2026-12-10. Supersedes the `#<…>` address form and its escapes
(`\#<`, `\>`, `\\`) in `address-delimiter-change-plan-2026-04-23.md` and, in
`plover-text-and-addresses-2026-11-27.md`, "Decoded Text"'s escape. In
`plover-untagged-scalars-2026-12-09.md`, "a raw `#<` in an untagged string" reads as a string
leading with `&`. The rest of those notes stands: the static type decides what's an address.

## Decision

- **An address on the wire is a string leading with `&`:** `&main:Box:1`, `&:x` (relative),
  `&:` (self). It runs to the end of the string: nothing closes it, and nothing inside it is
  escaped. An address is only ever a whole value.
- **`&` for readability:** a reference in Brevity is `&f`, `&c`, `&Text`, and on the wire it's
  the same idea.
- **No escaping.** A string leading with `&` always carries a tag in `ty`, and the tag says what
  it is: an actor's or class's type, an address; Plover's text type, a literal text. Every other
  string is text, as it's written: no `\` anywhere.
- **An untagged string leading with `&` is malformed:** an address whose tag was lost.
- **`from` and `to`** hold an address as they do now, bare: the field says what it is.

## Why not `#<…>`

- Escaping touched every string: each `#<` and `\` in a text, each `>` and `\` in an address.
- A closing delimiter let an address sit inside a larger string, and a runtime scan reads it
  there (erlang's `bv_under_payload_` re-roots any `#<…>` in any string of a reply). Nothing
  makes one; a lead character makes it impossible.
- Placing a collapsed `ty`'s tags (`plover-untagged-scalars-2026-12-09.md`) needs a value to say
  whether it takes one. A lead character says so as well as `#<` did, and with no tags for the
  delimiter, the tag of a text leading with `&` is what keeps it unambiguous.

## Considered

- **No marker, `ty` alone.** With scalars untagged, a collapsed `ty: "Box"` over `["hi",
  "main:Box:1"]` can't say which string it tags.
- **`^`**, rarer at the start of text (HTML entities start with `&`). The user chose `&`: an
  escape is a tag on the rare text, not a cost per string.

## Scalar tags

Under the scalar-tag cull (`plover-untagged-scalars-2026-12-09.md`), a text slot keeps its tag
only when its value leads with `&`. Until then every slot is tagged, so the switch needs no new
tagging.
