# `over`

LLM orientation: `over` maps a list to another list. It preserves list shape.

## Canonical Forms

Inline trailing block:

```brevity
result List[Integer] = over(nums) (item Integer) -> item + 1
```

Function reference:

```brevity
double = (
  n Integer
) -->
  return (n * 2) as Integer
end double

result List[Integer] = over(nums, &double)
```

A trailing block on the next line, no parens:

```brevity
result List[Integer] = over nums
  (item Integer) -> {
    return item * 2 as Integer
  }
```

The element and its index, from 0, when the function takes a second param:

```brevity
labels List[Text] = over(names) (name Text, i Integer) -> { "#{i}. #{name}" }
```

## Tested Behavior

- Parenthesized and no-paren call forms are supported.
- Inline trailing blocks and trailing blocks on the next line are supported.
- `&fn` works for file-level helpers and local lambdas.
- Empty lists map to `[]`.
- Untyped bodies can emit per-element `ty` component types.
- A bare function name without `&` is a compile error.
- A function of two params gets each element's index, an Integer from 0, as its
  second; one of one gets the element alone. A function by reference (`&f`) does the
  same. More params than two is a compile error. `List.map`, `filter` and `find`
  are `over`, so their functions take the index too.
- Standalone `over` (a statement, result discarded) runs its body per element
  for side effects, e.g. `over(nums) (item Integer) -> { total <- total + item }`.

## LLM Rules

- Use `&name` when passing a named function to `over`.
- Use `over` for element-wise transformation, not accumulation.
- Use `reduce` when the result is a single accumulated value.
