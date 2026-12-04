---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/dad911587df9c55f00d7f80dd2ee0e5664557aae
---
# An Object's names should be sorted and unique on every target

First of the Object model's tickets (`notes/object-model-2026-12-02.md`). Next:
`an-object-is-unpacked-by-its-shape-or-ty`.

Today: an Object's named fields are a JS object (insertion order), a Rust `serde_json::Map`
(sorted: `serde_json` is built without `preserve_order`), an Erlang map (sorted while it has 32 or
fewer keys). So named fields leave each target in a different order: on the wire, in printing, in
anything that walks them.

Want:
- Every target emits named fields sorted by name, on the wire and wherever an Object's names are
  walked.
- A construction naming a field twice is an error: a compile error where the shapes are known,
  a runtime error otherwise.

Decide first: a spread that repeats a name (`(...a, ...b)`), open in the note: an error, or the
later one wins. Default if the user doesn't decide: an error.

Done when: a test sends an Object built in reverse name order and gets it back sorted on js,
erlang and rust; the duplicate cases are tested; the full suite is green.

## Decision (default, 2026-12-02)

A spread that repeats a name is an error (the ticket's default; the user hasn't decided). Only a
reply can spread today, and a reply's spread drops the fields beside it on every target, so the
runtime case moves to `a-reply-s-spread-keeps-the-fields-beside-it`, which carries this default.
This ticket: names sorted on every target, and a name written twice in a construction or a reply
is a compile error.
