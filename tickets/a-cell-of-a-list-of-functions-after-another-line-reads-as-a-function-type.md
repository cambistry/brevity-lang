---
created: 2026-12-18
---
# A cell of a List of functions, after another line, reads as a function's type

Found working `rust-a-term-holding-a-lambda-that-captures-doesn-t-build-in-a-cell`; the same on
`main` (2bfac507).

```brevity
@a = { return 1 }
fs *List[() -> (Integer)] = [() -> 1]
```

"function signature mismatch: expected List[() -> (Integer)], got a List, which isn't a function
(line 2)". As the file's first line, `fs *List[() -> (Integer)] = [() -> 1]` compiles and holds
the List; `fs *List[Integer] = [1]` after `@a` compiles too. The declaration after another line is
taken for a typed function (`f (…) -> (…) = …`), its List type for a signature.

Want: the cell compiles wherever it stands, its value a List, with a test (compiled and run, every
target).
