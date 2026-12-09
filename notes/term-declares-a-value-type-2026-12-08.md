# `term` declares a value type (2026-12-08)

Decided with the user. Supersedes, in `value-types-2026-12-08.md`, "a value type is declared with
`value`". The rest of that note stands: "type" is the umbrella word for values and actors, and
"value type" is what `term` declares.

```brevity
term Point(x: Integer, y: Integer)
term Pair(Integer, Integer)
```

## The decision

- **The keyword is `term`.** `term Point(Integer, Integer)` reads "our term for a tuple of two
  integers": the declaration names a shape. It rhymes with Erlang's and Prolog's term (a name
  applied to arguments, compared by its content, no identity) without being a synonym for it.
- **`term` is reserved** (`KEYWORDS`, src/lexer.js), under the keyword rules of
  `keyword-names-2026-12-01.md`: only its bare name. `term:` as a key, `.term` as a member,
  `@term` and `#term` are ordinary names.
- **`type` is no keyword.** It is an ordinary name: a field, a param, a local, a cell. `type T(…)`
  fails as any parse error does, with no message of its own.
- **`value` stays an ordinary name.**
- **A term is its own type,** not an alias for its shape: `Point` and `Size` of the same shape
  are different types, tagged and checked as declared types.
- The interface notation declares one the same way: `term Point(Integer, y: Integer)`.

## Why not `value`

`value` is a common name, and a keyword is reserved or it isn't. A contextual keyword (reserved
only where a declaration starts) was refused as inconsistent.

## Not here

`global term …` (a term hoisted to the application's root): `investigate-global-term`.
