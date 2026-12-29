---
created: 2026-12-19
---
# Fix: A file-level name bound to a List is typed `List[Anything]`

Found working `a-value-bound-again-at-file-level-is-an-internal-error` (2026-12-19), on `main`
(a87d98fb) and its branch.

Problem: this compiles:

```brevity
xs = [1]
xs = ["a"]
@f = { return xs }
```

It's a change of type at file level, which the rebind checks refuse in a body. The file's cell for
`xs = [1]` is declared `List[Anything]` (the parser's `stateVarDecls`, and the typed tree's
binding), wider than its value, so neither the body's rebind check nor
`a-rebind-of-another-type-is-refused-everywhere`'s typed-tree one has a type to hold it to. A scalar
is typed by its value (`g = 5` is an `Integer` cell), and `g = "a"` after it is refused, rightly.

## Expect

- A file-level bind with no type written is typed by its value, a List by its element, as a
  body's is: `xs = [1]` is a `List[Integer]` cell.
- The program above is refused in the rebind's words, every target; `xs = [1]`, `xs = [2]` still
  compiles and a handler sees `[2]`.

## Blocked

Waits on `a-value-bound-again-at-file-level-is-an-internal-error` (sent back from review,
2026-12-19), the branch this was found on. On `main` (165220cf9) the program doesn't reach the
List's type: `xs = [1]`, `xs = ["a"]` and `g = 5`, `g = "a"` alike fail "internal: 'xs' was bound
with no type". The rebind check that would refuse it is that branch's (`bindName`, a bind with no
type written taking its value's), so this ticket's fix (typing the cell by its value, a List by its
element, in the parser's `stateVarDecls` and the typed tree's binding) can't be tested until it
lands. No code on `t/a-file-level-name-bound-to-a-list-is-typed-list-of-anything` yet.

Next, once it lands: rebase, type the file-level List cell by its element, the ticket's two
programs as tests on every target.

## Closed (2026-12-29)

A duplicate, folded into `a-rebind-of-another-type-is-refused-everywhere`, its details with it.
