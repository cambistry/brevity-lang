---
name: checking-claims
description: How to check Brevity syntax and design claims before making them — verify forms in docs/tests, don't trust note examples, newest note wins
metadata:
  type: feedback
---

- **Assume an unfamiliar shape already exists.** Before calling a shape new or proposing one, check `LANGUAGE_OVERVIEW.md`, `LANGUAGE_FEATURES.md` and `__tests__/`, and read one test that uses it. Inventing "new forms" for existing ones has derailed design talks repeatedly.
- **A note's example isn't proof.** Check a form against tests and generated code before recommending it.
- **Notes are dated, and the newest wins.** A note's head says what it supersedes. Before relying on a note, grep `notes/` for later notes on the same topic. Never answer design questions from memory.
- **Design rules live in notes/, not here.** When a correction is about the language, update or add a note; when it's about how I work, add it to a memory file.
- **A tuple-forwarding question isn't one.** A reply is a tuple as a call's args are; a value that is a call passes its tuple on wherever it stands as the reply (notes/every-name-is-typed-2026-12-08.md). Don't ask the user to confirm a forward.
- **A reply collapses; an op's args never do** (notes/opre-op-args-bracketed-re-collapsed-2026-12-11.md, superseding the op rows of opre-one-slot-inside-2026-12-10.md): on the wire, inside a runtime, in tests, fixtures, matrices, tickets and notes. `re: 1, ty: 'Integer'` and `re: { a: 1 }, ty: { a: 'Integer' }`, never `re: [1]` or `re: [{ a: 1 }]`; `op: [[5], 'f'], ty: 'Integer'`, never `op: [5, 'f']`. `ty` reduces `[T]` to `T` everywhere, an op's included. A review checks every `re`/`ty`/`op` a branch writes or holds against it. A "decided in building it" line in a note is the implementation's workaround, never a scope the user set: don't argue a rule's reach from it.
- **Every value and every slot is typed, everywhere** (notes/every-name-is-typed-2026-12-08.md; typed-tree-2026-12-09.md decision 7). Never pose a question, open item or design premised on a value or slot without its type ("where no ty travels"): there is no such place. A gap where the code drops a type is a bug to name, not a case to design for.
