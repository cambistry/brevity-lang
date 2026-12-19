# Keywords as names (2026-12-01)

## Decision
A keyword (`src/lexer.js` `KEYWORDS`) reserves only its bare name. No exceptions:

- **Bare: an error naming it.** A function, cell, typed cell, local, param, type or `:name`
  destructure under a keyword is `'kw' is a keyword and can't name …`.
- **Inflected forms are names:** `@kw`, `@kw!`, `@kw.`, `#kw`, `#kw!`. `@true`, `@null`,
  `@self`, `@new` and `@class` aren't pretty, but they're legal.
- **A key is a name:** `kw:` in a structure, a named param `(kw: n T)`, a destructure `kw: n = …`.
- **A member is a name:** after a `.`, read, written, or called (`!` and silent forms too).
  `class.x`, `self.x` and `base.x`, a keyword before the dot, keep their meaning.

## The entries
`new`, `update` and `set` also declare an actor's or a type's own entries, as functions
(`set = (n Integer) { … }`, `new = (…) -> *{ … }`, lineal too). As a function, a bare one is that
entry; as anything else, it is the keyword error. On the wire the entries are `$set`,
`$update` and `$new`, so `@set`, `@update` and `@new` (ops `set`, `update`, `new`) never meet
them: a class file's `$new` builds one beside its `@new`.

## `class` and `base`
Besides the keyword error, they can't be set (`class <- …`) or bound as a typed local
(`class Integer = …`) or a `use` binding: those say what the name means.

## Open
- A typed local under a keyword (`over Integer = 1`) fails as a plain parse error, since
  `kw T =` is also a statement form (`set name = …` a view setter, `type T = …`, `use S = …`).
