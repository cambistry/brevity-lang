---
created: 2026-12-17
---
# A split declaration skips its type and order checks

A local can be declared without a value and assigned later (`x Integer`, then `x = 42`; `operators/assignment.test.js`, shown in `__tests__/values/index.md` and `__tests__/operators/index.md`). The compiler checks neither the type nor the order. On the js runner:

| Case | Today |
|---|---|
| declare, assign, use | works |
| use before assign | compiles; errors at run time |
| declared, never assigned, used | compiles; errors at run time |
| assigned twice | compiles; the second wins |
| `x Integer` then `x = "a"` | compiles; replies `"a"` typed `Integer` |
| assigned in an `if` (one branch or both) | refused: "Cannot re-bind 'x' inside an if block" |
| declare then assign at file level | refused: "Conflicting type declarations for 'x': 'Integer' vs 'Anything'" |

The sharpest case: `p Point = (x: 1, y: 2)` is refused (a tuple isn't a `Point`), but split, it compiles and `p.x` replies with no `re`:

```brevity
term Point(x: Integer, y: Integer)
@f = () -> {
  p Point
  p = x: 1, y: 2
  return p.x
}
```

Wanted, so the docs can say it plainly:

- an assignment to a declared name is checked against its type, as the one-line form is
- a read before the name is assigned on every path is a compile error
- a declared name is assigned once
- decide: assignment in both branches of an `if` (likely yes), and the file-level form

Once it lands, `values/index.md` and `operators/index.md` state the rule.
