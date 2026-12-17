---
created: 2026-12-17
---
# Documentation prose accuracy

A pass over all the documentation, the md docs (top-level and each `__tests__` directory's) and the comments in test files, checking the prose is accurate: what it says the language, compiler, runtimes and Plover protocol do matches what the tests show. No substantial restructuring: correct sentences, examples and claims in place.

Follows `correct-code-documentation`, which brought the syntax up to date. The tests are definitive; where prose and a test disagree, the prose changes, and a test that looks wrong is flagged or filed rather than changed.

Includes `docs/self-sends-implementation.md` (old `#selfSend` signature, `fr: "__self"`).

No jest runs: snippets are checked by compiling them outside the suite.
