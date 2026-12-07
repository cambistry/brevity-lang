---
created: 2026-12-07
---
# There should be no Tuple type in Brevity. It is a language form, not a type.

## Decision (2026-12-07, the user)

- **A tuple's type is its shape,** `(Integer, k: Integer)`, written or inferred, never a name:
  no `Tuple` type. A tuple whose shape isn't known isn't held by a name: it's built
  (`(1, k: 2)`), spread (`...x`), destructured, taken by a rest param (`(...args)`) or forwarded
  (`-> f()`). A cell holds a declared type or a Map.
- **No computed key on a tuple:** `Tuple.has`, `Tuple.put`, `Tuple.get` go, with nothing added in
  their place. Code that needs one uses a declared type or another form.
- Follows `notes/tuple-2026-12-06.md` (the name) and `a-tuple-s-wire-tag-is-its-shape` (no tag
  names a tuple on the wire).
- **The literal is the form, anywhere a value stands** (the user, 2026-12-07): parentheses holding
  a comma or a \`name:\` are a tuple: \`f((k, b: "x"))\`, \`return r: (k, b: "x")\`,
  \`if (c) (k, b: "x") else null\`, \`[(1, 2), (3, 4)]\`. \`(x)\` stays \`x\`. A shape type joins
  unions: \`(Integer, b: Text) | null\`. \`Tuple(…)\` goes.

## Folded into `a-tuple-is-a-form-not-a-type` (2026-12-07, the user)

Its work is that ticket's; this one closes when it lands.
