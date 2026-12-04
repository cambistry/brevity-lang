---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/b1ef44b1041bc68006b374d833e1104b3cd259ab
---
# Text is NFC where it enters a program

notes/text-normalization-2026-12-02.md. Put Text in NFC wherever it enters a program, on js,
erlang and rust: a literal (at compile time), a message off the wire (where the runtime
unescapes it), a file read as Text and a folder's names (opre's File and Dir), the process's
args and environment. Blob is left as it came. rust needs the `unicode-normalization` crate
(every `rust/w*` workspace rebuilds its dependencies once).

Done when: `"e\u{301}" == "\u{e9}"` and `Text.size("e\u{301}") == 1` on all three targets; a
message and a file holding the decomposed form arrive composed; a Blob keeps its bytes.
