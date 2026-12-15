---
created: 2026-12-15
---
# Decide: a Blob's wire form

From `notes/typed-tree-target-values-2026-12-15.md` (Open). Filed by
`typed-tree-each-target-s-values-describe-themselves`.

No note gives a Blob's form on the wire. Today every target sends it as a JSON string, the same as
a Text, and tags it `Text` when its tag is read off the value; erlang writes bytes that aren't
UTF-8 raw, which isn't valid JSON, and js holds a Blob as UTF-8-decoded text, so bytes that aren't
UTF-8 can't be held at all.

Options: a JSON string of its bytes in base64 or hex, told by its `Blob` tag (`Blob` already has
`to_hex`/`from_hex`); an array of byte values; a string with a form of its own (as an address has
`#<…>`). The `typed-tree-*-values-describe-themselves` tickets wait on it for their Blob cases.

## Blocked

The decision is the user's. Options, from the ticket:
- (a) a JSON string of its bytes in base64, told by its `Blob` tag (a Blob always keeps its tag,
  as the untagged-scalars proposal keeps every non-Text tag);
- (b) hex, the same way (`Blob.to_hex`/`from_hex` exist);
- (c) an array of byte values;
- (d) a string with a form of its own, as an address has `#<…>`.

Leaning: (a). Compact, valid JSON whatever the bytes, every target has it in its standard library,
and the tag already says the kind. (c) is four times the size. (d) puts a second escape rule in
Text. (b) is twice base64's size, but readable in a log.

Done: nothing. Next, once decided: the form in a note, and each target's codec reads and writes
it; the three `typed-tree-*-values-describe-themselves` tickets take their Blob cases from it.
