---
created: 2026-12-16
---
# Rust: a function in a List of mixed types is tagged `Text`

Found readying `overloads-are-tuples-a-the-paren-syntax`; `main` (24f74135) does the same.

```
f = (x Integer) -> x * 2
@listed = (n Integer) -> {
  xs = [&f, n]
  return xs
}
```

`op: [[3], 'listed']`: js `re: ['#<:~f>', 3]`, the function slot tagged `%f`; rust
`re: ['~f', 3], ty: ['%t', 'List', ['Text', 'Integer']]`. The element's type is a union, so rust
tags each element from its value at run time, and an address reads as Text. A List of functions
alone (`[&f, &f]`) is tagged `%f` on both. On the branch, `[(x Integer) -> x * 2, n]` replies the
same on rust.

Done when: a function in a List of a union type is tagged as one on every target, with a runtime
test.
