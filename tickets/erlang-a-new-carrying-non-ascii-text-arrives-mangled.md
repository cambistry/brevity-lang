---
created: 2026-12-17
---
# Fix: Erlang: a `$new` carrying non-ASCII text arrives mangled

Problem: `__tests__/core_types/grapheme_text.test.js` fails 3 tests on erlang, on `main` at d24d2b16 as on `t/correct-code-documentation`:

- `GraphemeText via DI — a constructor document › constructs GT and calls size()` and `› calls first() — full grapheme cluster`: the outbound `$new` carries `{ text: "é" }`, and erlang sends `{ text: "�" }`. The other targets send `é`.
- `GraphemeText concat/append!/at › gt.at(1) — grapheme indexed`: no reply (`undefined` where `{ re: { result: "😀" } }` is expected).

The text looks re-encoded somewhere on the way out of the Erlang actor (a binary read as latin-1, or a list of code points written as bytes).

Expect: erlang sends `é` in the `$new` and replies `{ re: { result: "😀" } }`, as those tests hold.

Found by the correct-code-documentation readying run.
