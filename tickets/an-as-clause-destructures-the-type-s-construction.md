---
created: 2026-11-28
---
# A type's `as` should take the type's value, for a type of any number of fields

Depends on `an-as-clause-is-written-without-self` (same code, `src/type_namespaces.js`), the second of the three in the queue.

Today: an `as` clause in a type's block is accepted only on a type of one field, and its param
receives that field's value (`a-one-field-type-declares-self-as-presentations`). On a type of two
fields it is a compile error ("only a type of one field presents itself as another").

Want: `as` is an ordinary entry of the type's namespace
(`notes/type-namespaces-settled-2026-11-27.md`, "Explicit params, no `self`"). Decision
(2026-11-28).

- **`as` takes exactly one param: the type's value.** The body destructures it with an ordinary
  destructure.
- **Any number of fields.** The one-field restriction goes.
- **The one-field case follows the same rule.** Its param is the value, not the stored field.

```brevity
type Point(Integer, Integer) {
  as Text = (point) -> {
    x, y = point
    "#{x}, #{y}"
  }
}

type Lines(Text) {
  as List[Text] = (lines) -> {
    (text) = lines
    Text.split(text, "\n")
  }
}
```

Exercise:
- `as` on a type of several fields, positional and named.
- `as` with no param, or with more than one, is a compile error.
- The existing one-field `as` tests in `__tests__/types/type_namespaces.test.js`, moved to the
  value param.
- Every target.

Out of scope:
- Destructuring in a param list (`as Text = (x Integer, y Integer) -> …`):
  `a-function-takes-its-params-from-part-of-an-input-object`.
- Writes: a type's block has no `set` (`a-type-s-block-declares-no-set`, landed before this).

**Done (2026-11-28):** an `as` in a type's block takes one param, the type's value, and its body
destructures it; the one-field restriction is gone (src/type_namespaces.js). No param, more than
one, a named or rest param, or a param typed other than the type is a compile error. Tests in
`__tests__/types/type_namespaces.test.js` ("a type presents itself": Lines, `Point(3, 4)` as
Text, `Span(from:, to:)` as Integer); `__tests__/types/index.md` follows. Reading a one-field
type's value with a typed bind (`text Text = lines`) is
`a-type-s-value-is-read-by-under-destructure-unless-it-presents-as`
(`notes/a-type-s-value-under-destructure-and-as-2026-11-28.md`).
