---
created: 2026-12-18
---
# Fix: A cell of a List of functions, after another line, reads as a function's type

Found working `rust-a-term-holding-a-lambda-that-captures-doesn-t-build-in-a-cell`; the same on
`main` (2bfac507).

Problem: this is refused:

```brevity
@a = { return 1 }
fs *List[() -> (Integer)] = [() -> 1]
```

"function signature mismatch: expected List[() -> (Integer)], got a List, which isn't a function
(line 2)". As the file's first line, `fs *List[() -> (Integer)] = [() -> 1]` compiles and holds
the List; `fs *List[Integer] = [1]` after `@a` compiles too. The declaration after another line is
taken for a typed function (`f (…) -> (…) = …`), its List type for a signature.

Expect: the cell compiles wherever it stands, its value a List, with a test (compiled and run, every
target).

## Blocked

Fixed by `a-cell-with-no-first-value-after-another-line-isn-t-declared`'s branch: both came from
one parser condition (a cell read only before the body's first function). That branch's test
(`__tests__/operators/ref.test.js`, "ref — a file cell after a function") holds this ticket's
shape, `fs *List[() -> (Integer)] = [() -> 1, () -> 2]` after a function, run on every target.
Waits on it landing; then this one is done, with nothing of its own to land.

## Closed (2026-12-29)

Right on `main` (65bd5e8d3). Landed with 4fbebf957; the cell compiles after a function and holds its List on js, erlang and rust (`__tests__/operators/ref.test.js`, "a file cell after a function").
