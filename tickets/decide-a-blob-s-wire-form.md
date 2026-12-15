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
