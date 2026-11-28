---
created: 2026-11-28
---
# An `as` clause should be written without `self`

Today: a projection clause is `self as T = …`, in an actor's block and in a type's block
(`__tests__/keywords/self_as.md`, `a-one-field-type-declares-self-as-presentations`).

Want: `as T = …` in both. `self` is implicit. In a type's block it also implies the type is an
actor, which it isn't: a type's entries take their input as a param (`as List[Text] = (text) -> …`),
an actor's read its own cells (`as Integer = () -> 1`). This ticket changes the spelling only:
what a type's clause receives is `an-as-clause-destructures-the-type-s-construction`, next in the
queue.

- A clause is `as Type` at the start of a block entry, followed by `=` (same line, or the next
  line in the lineal form).
- Decision (2026-11-28): the `=` decides. A lambda's body (`-> expr`) may take its return type
  as `as Type` on the next line (`src/parser.js`, the `->` body path skips line breaks before
  the attestation). After `as Type`, an `=` on the same or the next line makes it the
  enclosing block's clause; anything else is the body's return type.
- `self as` is not a form: it fails as an ordinary parse error, with no detector.
- `self` keeps its other uses (`return self`, `self` as a value).
- The wire form (`op: ["T", "as"]`) is unchanged.
- Every target; tests, `__tests__/**/*.md`, `LANGUAGE_FEATURES.md` and `docs/SYNTAX_CRIB.md`
  follow. Dated notes stay as written.

Lands after `a-type-s-block-declares-no-set`, so a type's block has no `set` left to respell.
