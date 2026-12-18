---
created: 2026-12-16
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-function-in-a-list-of-mixed-types-is-tagged-text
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

## Done

Every target was wrong, not rust alone: js and erlang tagged the function's slot with the List's
union (`['%or', ['%f', …], 'Integer']`), which no `ty` holds (notes/opre-list-tags-2026-12-10.md);
erlang and rust sent the function as its op label (`~f`), js as its address (`#<:~f>`); rust tagged
it `Text`, and a lambda's address, tagged `Text`, went out escaped (`\#<:lambda:@0>`).

- **A function reference as a value is its address** (`#<:~f>`) on erlang and rust, as on js and
  as a lambda's is (src/codegen/{erlang,rust}/expressions.js `FnRef`); a call through one still
  reaches the function (`self_send`, `bv_call_fn_at` take the address).
- **A union slot's tag is its value's own** on every target (js `_bv_own_tags`, erlang
  `bv_msg_tagged_`, rust `bv_union_own`): a function value by its signature, an actor held by its
  address as it came (js), and an address where Text isn't a member and one member is a function,
  that function.
- Test: `__tests__/functions/functions_in_lists.test.js`, every target: `[&f, n]`, a lambda beside
  an Integer, `[&f, &f]`.

Filed: `a-call-of-a-function-taken-from-a-list-has-no-type` (Exterminate; `List.at` of a List of
functions, then called: "No type for this FunctionCallExpr", `main` too).

### Probed

js, erlang and rust, `main` (11e08511) beside the branch:

| Shape | `main` | branch |
|---|---|---|
| `[&f, n]` replied | js `#<:~f>` tagged `%or`; erlang `~f`, `%or`; rust `~f`, `Text` | `#<:~f>`, `%f …`, `Integer`, all three |
| `[(x Integer) -> x * 2, n]` | js, erlang `%or`; rust `\#<:lambda:@0>`, `Text` | `#<:lambda:@0>`, `%f …`, all three |
| `[&f, &f]` | js `#<:~f>`; erlang, rust `~f`; `%f` each | `#<:~f>` each, `%f`, all three |
| `g = &f`, replied; `apply(&f, …)`; a group's value; overload values | (the functions tests) | unchanged: `functions/` on erlang and rust, all pass |
| `g = List.at(xs, 1)`, `g(n)` | "No type for this FunctionCallExpr" | the same: filed |

Not probed: a function in a named field of a Tuple beside other types.
