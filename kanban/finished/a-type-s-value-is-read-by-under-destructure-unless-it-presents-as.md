---
created: 2026-11-28
---
# A type's full value should be read by under-destructure, unless it presents itself as the type

Design: `notes/a-type-s-value-under-destructure-and-as-2026-11-28.md`.

Today (probed 2026-11-28, js):
- `type Lines(Text)`, `ls Lines = Lines("q")`, then `text Text = ls` compiles and binds the
  whole value, `{"0": "q", "__type": ":Lines"}`, typed as Text: a silent mistype.
- `ls as Text` fails: "Cannot render Lines as Text".
- In a type that declares any `as`, `text Text = lines` fails: "'Lines' presents itself as
  'List[Text]', not as the type 'text' is declared with".

Want:
- A plain bind of a type's value copies it (`q = p` stays a Point). Only Object unwraps.
- `x T = v` and `v as T`, where `T` is the type of `v`'s first positional field and `v`'s type
  declares no `as T`, read that field (under-destructure). Full and typed destructures as today.
- A declared `as T` takes precedence over the under-destructure.
- Inside `as T = (v) -> …`, `x T = v` or `v as T` is a compile error.
- On a type of one field, `as T` where `T` is that field's type is a compile error.
- Otherwise a typed bind or `as` to a type the value neither presents as nor holds first is a
  compile error, as today.
- Every target.

Then the `as` examples can read their field with a typed bind, as in
`an-as-clause-destructures-the-type-s-construction`'s example (`text Text = lines` in place of
`(text) = lines`).

Related: `fix-a-one-name-destructure-takes-the-first-of-several-fields` (`(x) = Point(1, 2)` is
an error; `x Integer = p` is this ticket's under-destructure).

## Decisions (2026-11-28)

- **A plain bind copies.** `x = n` of a `Num` binds a `Num` (today: "requires a type annotation").
  Unwrapping is unique to Object; this changes how a declared type destructures.
- **Assignable, ordered.** For `x T = v` (and `v as T`), with `v` of a declared type `V`:
  1. if `V` is assignable to `T` (`T` is `V`, `Anything`, a union holding `V`…), or the bind is
     untyped, the whole value wins;
  2. else a declared `as P` with `P` assignable to `T` is called;
  3. else the first positional field, if its type is assignable to `T`, is read;
  4. else a compile error.
- **Named fields are read by name,** as today. A type of only named fields has no step 3.
- **Out of scope:** passing a type's value to a param of its field's type stays a compile error
  (in design separately).
- **Runtime too.** A reply's `ty` names its concrete type, so a typed bind of a value known only
  at runtime takes the same order in the runtime `as`, and a message that fits none is rejected.

## Done (2026-11-28)

- `src/type_value_reads.js`: the ordered read of `x T = v`, `v as T` (in a bind, a call's arg, a
  reply field, a tail value), with the errors for no fit, a clause reading its own value as its
  own type, and a one-field type presenting itself as its field's type. The typed-bind
  presentation call moved here from `src/type_namespaces.js`.
- `src/validate.js`: an unannotated `x = y` takes `y`'s known type (it failed for any value).
- The runtime `as` (js, erlang, rust) falls back to a declared type's first positional field.
- `src/codegen/erlang/statements.js`: a typed bind of a local held as an address passed no
  statement index to `resolveSSAName`.
- Tests: `__tests__/types/type_value_reads.test.js`; `type_namespaces` reads `text Text = lines`.
- Filed: `a-reply-of-a-private-call-with-a-block-body-carries-its-type`.
