---
created: 2026-12-29
---
# Fix: a dynamic value is read by its slot's type, not its own

Problem: a function value goes out as Text, or by its slot's signature, on every target.

```brevity
g5 = () -> 5
any1 = (x Anything) -> 1
idU = (f () -> (Integer | Text)) -> f
narrow = (f (Integer) -> (Integer)) -> f
@inList = (n Integer) -> { xs List[Anything] = [(x Integer) -> x * 2, n]; return xs }
@union = { return idU(&g5) }
@args = { return narrow(&any1) }
```

| | `ty` today | expect |
|---|---|---|
| `inList(3)` | `['%t', 'List', ['Text', 'Integer']]`, the address escaped | the lambda's own `%f`, its address |
| `union` | `re: [['%or', 'Integer', 'Text']]` | `re: ['Integer']` |
| `args` | `args: ['Integer']` | `args: ['Anything']` |

Problem: a `List[Anything]`, which holds no null, takes one.

```brevity
@door = (xs List[Anything]) -> List.size(xs)                                   \ [1, null]: js, rust 2; erlang refuses it, right
@as = (xs List) -> { ys List[Anything] = xs as List[Anything]; return List.size(ys) }   \ 2 on every target
```

Problem: equality of a dynamic value and a number throws.

| Given | js | erlang | rust, right |
|---|---|---|---|
| `(a Anything) -> a == 2.5`, a Text | error | error | `false` |
| `(a Anything) -> a != 2.5`, a Text | error | error | `true` |
| `(a Integer \| Text) -> a == 2`, a Text | error | `false` | `false` |
| `(a Integer?) -> a == 2`, `null` | error | `false` | `false` |

## Expect

Each is decided once, in the front end (notes/codegen-decides-nothing-2026-12-22.md), and read off the tree.

1. **A function value is tagged by its own type,** args as well as reply, in a List's element too
   (src/slot_tags.js).
2. **A `List[Anything]` refuses a null element** at a param and by `as`; a bare `List` (`List[Anything?]`)
   takes it. The param's type and the `as` descriptor say so (`asDescriptor` gives `l: null` for
   `ofAnything`), no matcher by itself.
3. **An `==` with a dynamic operand compares by value,** values of different kinds being unequal. The node
   says which comparison it is (js's `_bv_num_op` and erlang's float compare choose by their operands).

What erlang and rust need to read a function value's own type is theirs:
`erlang-doesn-t-read-a-function-value-s-own-type`, `rust-doesn-t-read-a-function-value-s-own-type`.

Tests: a runtime test of each on every target, 1's beside `__tests__/cam/instance_function_values.test.js`;
a `front` test of 2's descriptor and 3's node.

## Merged from

- `a-function-in-a-list-of-anything-goes-out-tagged-as-text`
- `a-function-value-in-a-slot-declared-wider-goes-out-untagged`
- `a-list-of-anything-holds-no-null-element-at-the-door-and-through-as`
- `equality-of-a-dynamic-value-and-a-number-throws-on-js-and-erlang`

Each holds its own history, probes and send-backs. What is listed above was rechecked on `main`
(6e6837d42, 2026-12-29), but where it says otherwise.
