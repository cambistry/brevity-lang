---
created: 2026-12-30
blocked: design
---
# Fix: a function type's input and a function's param of one spelling differ

Found working `rust-doesn-t-read-a-function-value-s-own-type` (parent
`a-dynamic-value-is-read-by-what-it-is`).

Problem: `n Integer` is a positional param in a function's header and a named input in a function
type (src/parser.js `parseFunctionType`: "name Type — named field (whitespace)"). So one lambda has
two tags:

```brevity
Box = *() -->
  @handLam = () : ((n Integer) -> (Integer)) -> { return (n Integer) -> n + 2 }
end Box
b = Box()
@boxLam = { b.handLam() }
@call = () : Integer -> { k = b.handLam(); return k(1) }
```

- The lambda's own form (src/validate.js lowerFnRefReplies, its reply's `wireTag`):
  `['%f', { args: ['Integer'], re: ['Integer'], writes: false }]`.
- Its declared reply's: `['%f', { args: [{ n: 'Integer' }], re: ['Integer'], writes: false }]`.
- `boxLam` replies the declared one on every target (`__tests__/cam/rooted_addresses.test.js`), and
  `k(1)` calls it positionally all the same.

notes/wire-type-encoding-2026-11-21.md has a function type's signature "exactly as an op's", and an
op's `n Integer` is positional (`op: { y: 3 }`).

## Blocked

Which does `n Integer` mean in a function type?

- **A. Positional, as in a header** (`n: Integer` named, as `(Text, n: Integer)` writes it in a
  shape). The two tags agree; a type that names a positional input names it for the reader only.
- **B. Named, as now.** A positional lambda in a slot of a named input is then a mismatch for the
  checker to refuse, and `k(1)` a call to refuse.

Leaning A: the note's rule, and the call `k(1)` already reads it so.

Until it's decided, a lambda's row in the table of function values (`ast.arms`, src/slot_tags.js)
takes the declared function type it is written into, a reply's (`placedTy`), so rust's table and
js's and erlang's tag agree.

## Expect

One meaning for `n Integer` in a header and a function type, by the decision; the lambda's two tags
one; `placedTy` gone.

Tests: `__tests__/cam/rooted_addresses.test.js`'s `aLam`, `boxLam`, on every target; a `front`
test of the type's encoding (`__tests__/types/wire_type_encoding.front.test.js`).
