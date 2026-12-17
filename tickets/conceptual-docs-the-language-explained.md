---
created: 2026-12-17
---
# Conceptual docs: the language explained

Following the root README, rewrite the three conceptual documents a reader reaches next, in the same spirit: built from the language itself, serious but lay-readable.

- `docs/PLOVER.md`: the actor model and the protocol.
- `LANGUAGE_OVERVIEW.md`: a walkthrough of the language in one sitting. It has become a dense spec (half of it is inheritance and `super` rules); keep the walkthrough and point to the test-directory docs for the fine print.
- `docs/VALUES_AND_ACTORS.md`: the two kinds of thing.

Tests are definitive. Examples are compiled and run outside jest; no test suite runs.
