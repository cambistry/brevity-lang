---
created: 2026-12-16
---
# A file-level tuple of function values, destructured, leaves its names untyped

Found reviewing `overloads-are-tuples-a-the-paren-syntax`. The same on `main`.

```brevity
dbl = (x Integer) -> x * 2
inc = (x Integer) -> x + 1
pairFile = (&dbl, &inc)
@go = (n Integer) -> {
  a, b = pairFile
  return a(n) + b(n)
}
```

Every target: "'b' needs a type: nothing gives its slot one. Write it: 'b T'". The same tuple bound in
the handler's body (`p = (&dbl, &inc)`, then `a, b = p`) or destructured directly works. Every name
is typed (`notes/every-name-is-typed-2026-12-08.md`): the file-level bind's type isn't carried to
its destructure.

## Work

- `a, b = pairFile` types `a` and `b` from the file-level tuple, every target; a runtime test.
