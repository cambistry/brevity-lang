---
created: 2026-12-16
---
# Decide: a function type's arg typed by a tuple shape

Follow-up of `a-bound-name-is-never-typed-by-a-raw-tuple-shape`.

Today: that ticket refuses a shape as a bound name's type
(`notes/a-tuple-shape-types-only-a-function-2026-12-16.md`), named params of an interface included
(`take (o: (Integer, Integer)) -> ()`). An unnamed arg slot of a function type still takes one, and
compiles:

```brevity
use Sink = "Sink" as { take (Integer, (Integer, b: Text)) -> (), put ((Integer, k: Text)) -> () }
f (Integer, (Integer, Integer)) -> (Integer) = …
```

The note's reason applies as well (a tuple inside the tuple an arg list already is, which is what
makes `f((1, 2))` ambiguous), but it names bound names only.

Expect: not decided.

Decide: refused as a named param is (leaning: yes, by the note's reason), or kept as a function
type's own form. Then the error, and `__tests__/core_types/tuple_wire_tag.test.js`'s `Sink.take`
migrated (a `term`).
