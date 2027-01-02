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

## Done

- **Where:** `checkList` in `src/validate.js` (checkTextArgsAndOperands), beside the Text and Blob functions' check: a List function's first arg, the List it reads, whose type is known and isn't a List, is refused, saying its type. A union is judged by its members (null left to checkNullableUses). `List.range`, which makes a List (`noReceiver`), takes none. `concat`'s other args are refused already, by their own check.
- **Test:** a describe in `__tests__/front/core_types/list_validation.front.test.js`: an Integer, a Text, and a union with a member that isn't a List refused; a List, and `List.range(n)`'s, compile. Front: 6052 pass. js: 5136 pass.

### Probed (js compile, main | branch)

| `r … = …` | main | branch |
|---|---|---|
| `List.first(n)`, `n Integer` | `Cannot bind 'r Integer' to a value that may be null (Anything \| null)…` | `'List.first' takes a List, got an Integer` |
| `List.size(t)`, `t Text` | compiles | `'List.size' takes a List, got a Text` |
| `List.size(u)`, `u Integer \| List[Integer]` | compiles | `'List.size' takes a List, got Integer \| List[Integer]` |
| `List.empty?(b)`, `b Boolean` | compiles | `'List.empty?' takes a List, got a Boolean` |
| `List.size(xs)`, `List.range(n)`, `List.append(xs, n)` | compile | compile |
| `List.concat(xs, n)` | `List.concat on List[Integer]: argument must be a List, got Integer` | the same |
