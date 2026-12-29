---
created: 2026-12-28
---
# Fix: equality of a dynamic value and a number throws on JS and Erlang

Found in the third review of `the-lowered-tree-carries-each-dynamic-arg-s-and-untagged-reply-s-wire-tag`
(its fix of `a == 2` for an `Anything` holding a Text, on JS, covers only an Integer literal); the
same on `main`.

Problem:

```brevity
@any = (a Anything) -> a == 2.5
@ne = (a Anything) -> a != 2.5
@uni = (a Integer | Text) -> a == 2
@opt = (a Integer?) -> a == 2
```

| Shape, given | JS | Erlang | Rust |
|---|---|---|---|
| `any`, a Text, a Boolean or a Blob | error | error | `re: false` |
| `any`, `2.5` | `re: true` | `re: true` | `re: true` |
| `ne`, a Text | error | error | `re: true` |
| `uni`, a Text | error | `re: false` | `re: false` |
| `opt`, `null` | error | `re: false` | `re: false` |

In an `if` (`if (a == 2.5) 1 else 0`) the same.

Expect: equality of values of different kinds is `false` (Rust's answer) on every target. Which
comparison an `==` makes (numeric, or by value) is the front end's to decide from its operands'
types (notes/codegen-decides-nothing-2026-12-22.md): one operand dynamic (an `Anything`, a union, an
optional) compares by value, and each target reads that off the node, rather than each choosing by
its operands (JS's `_bv_num_op`, Erlang's float compare).

## Closed (2026-12-29)

Merged into `a-dynamic-value-is-read-by-its-slot-s-type`.
