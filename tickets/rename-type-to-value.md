---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/commit/f46d60856ce79d05fdbf14c0b19881eb7c89dee6
---
# Rename `type` to `term`

A value type is declared with `term` (the user, 2026-12-08; the slug keeps its first name):

```brevity
term Point(x Integer, y Integer)
term Lines(Text) {
  @lines = self(t) -> …
}
```

from `type T(params) {}`.

## Decision (the user, 2026-12-08)

- **The keyword is `term`,** not `value` (`notes/value-types-2026-12-08.md` chose `value`; this
  supersedes that one choice, the rest of the note stands). `term Point(Integer, Integer)` reads
  "our term for a tuple of two integers": the declaration names a shape. It rhymes with Erlang's
  and Prolog's term (a name applied to arguments, compared by its content, no identity) without
  being a synonym for it.
- **Why not `value`:** it is a common name, and a keyword is reserved or it isn't. No contextual
  keyword ("only where a declaration starts"): refused as inconsistent.
- **`term` is reserved,** in `KEYWORDS` (src/lexer.js), under the keyword rules of 2026-12-01
  (`notes/keyword-names-2026-12-01.md`): only its bare name. `term:` as a key, `.term` as a member,
  `@term` and `#term` stay legal. Nothing in the tests or the board names anything `term`.
- **`type` is no keyword** (the note): it leaves `KEYWORDS` and is an ordinary name. `type T(…)`
  then fails as any parse error does, with no message of its own (memory/compiler.md).
- **`value` stays an ordinary name.** No test's `value` changes.
- **A term is its own type,** not an alias for its shape: `Point` and `Size` of the same shape
  stay different types, tagged and checked as declared types are today. Only the keyword changes.
- "Type" stays the umbrella word (values and actors) in notes, docs and errors; "value type" for
  what `term` declares.

Not here: `global term …` (a term hoisted to the application's root), designed in
`investigate-global-term`.

## Work

- The lexer and parser keyword: `term` in, `type` out.
- Every `type T` in the tests (84 files), the board's `.bv` files, LANGUAGE_OVERVIEW and
  LANGUAGE_FEATURES.
- Errors and comments that name the keyword. No migration wording.
- A note, `notes/term-declares-a-value-type-2026-12-08.md`: the decision and reasons above,
  superseding "a value type is declared with `value`" in `value-types-2026-12-08.md`.
- Tests: `term` declares both shapes (record and one positional field); bare `term` as a name is
  the keyword error, its inflected forms compile (the live-list tests of
  `every-keyword-in-every-name-position` cover it once it's in `KEYWORDS`); `type` is a legal
  name (a field, a param, a local); `type T(…)` is an error.
- The full suite and the board's tests (`npm run test && npm run test:board`).
