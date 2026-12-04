---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/f62df0de324384cfebba989494dd7134501ddd55
---
# A Dir's entry is used in a lambda

Found building `the-board-model-places-cards-in-columns`. A Dir's entry read or written in a
lambda's body is refused at compile time, with the message for a misuse of an entry:

```brevity
over(others) (n Text) {
  l Lines | null = lists[n]
  lists[n] <- Lines.from(left)
}
```

"'lists[…]': a Dir's entry is read as its type ('d Lines = lists[k]'), written …": both forms
here are the ones it names. `lowerDirUse` (`src/type_namespaces.js`) lowers a function's own
statements and not a lambda's.

Want: an entry read, written and called in a lambda's body as in a function's, on every target
that has `fs`, with a test. `kanban/bv/lists.bv` loops with `repeat while` and a function until
then.
