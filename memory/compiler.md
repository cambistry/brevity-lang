---
name: compiler description: Rules for changing the compiler — no silent acceptance, no detectors for non-forms, no migration wording, refusals are often gaps metadata: type: feedback
---

- **No silent acceptance.** Unrecognised input throws where it's met. Never consume, skip, or discard tokens or characters a branch doesn't use. Removing detectors on 2026-11-19 exposed many accept-anything paths: a lexer skipping unknown characters, `else { consume(); }`, a parse-and-discard `} : Type`, and no name resolution at all.
- **Fix the general path, not the input.** For a bad-input bug, ask what else that path accepts. If removing a check makes a form compile, dump its tokens and AST to see what it became.
- **No detectors for non-forms.** Brevity is unreleased and has no users. Abandoned or foreign syntax (`**{`, `Self`, `$x`, `|` subclassing…) fails as an ordinary parse or resolve error, like a typo. Delete such checks, but keep the test that the form fails, asserting only that it errors. Specific diagnostics are only for real forms misused.
- **No migration wording ever** in errors, comments or docs ("retired", "no longer", "deprecated", "now", "instead"). History belongs in notes/.
- **A refusal is often a gap.** "Can't X yet" in the transpiler isn't a language rule. Check its comment and the notes, reason from uniform semantics (closures and classes both message their enclosing scope), and credit the runtime plumbing that already exists when scoping.
- **AST field names** (`initBody`, `constructorBody`, …) are structural names. Don't rename them to match the user-facing vocabulary.
- **Brevity style:** an `if` of one value per branch is `if (c) a else b`, never `if c { a } else { b }` (notes/single-expression-if-2026-12-06.md). Braces only for a branch of statements.
- **One rule, decided once** (2026-12-22, notes/codegen-decides-nothing-2026-12-22.md). A branch that decides a shared rule (a type, a wire tag, an address's arm, a capture's place) in a codegen, or in more than one, is sent back to lower it in the front end, whatever its runtime results. Reviews and self-reviews check structure as well as behaviour: name each per-target copy of a decision the branch adds. No per-target patching of a shared rule until the restructure is done.
