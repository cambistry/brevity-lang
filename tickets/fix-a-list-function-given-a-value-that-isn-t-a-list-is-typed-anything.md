---
created: 2026-12-31
branch: t/fix-a-list-function-given-a-value-that-isn-t-a-list-is-typed-anything
---
# Fix: a List function given a value that isn't a List is typed Anything

Found sweeping "No type for this …" for `a-bare-method-on-a-text-local-and-prepend-in-an-expression-give-internal-errors` (2026-12-31).

Problem:

```brevity
@go = (n Integer) -> {
  r Integer = List.first(n)
  return r
}
```

is refused as `Cannot bind 'r Integer' to a value that may be null (Anything | null): assert it with 'as Anything', …`: the Integer given isn't refused, and its element is read as Anything. `Text.size(n)` is refused: `'Text.size' takes a Text, got an Integer`.

Expect: a List function given a value that isn't a List refused saying so, as a Text function is: `'List.first' takes a List, got an Integer`.
