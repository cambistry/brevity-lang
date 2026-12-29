---
created: 2026-12-28
---
# Fix: a cell a class block inherits, written in an `if` block, is refused

Problem: a write to a cell a class block inherits compiles at a function's top level and is refused
inside an `if` block: "Cannot set 'total' — only '*Type' variables support '<-'". The same on
`main` (2b2ed6dd0), on every target.

```brevity
@T = () -> *{} ^ {
  total *Integer = 5
}
@U = @T ^ {
  @top! = { total <- total + 1 }
  @inIf! = (c Boolean) -> { if (c) { total <- total + 1 } }
}
```

`@top!` compiles; `@inIf!` is refused. `base::total <- …` in an `if` block likewise.

Expect: it compiles in an `if` block too, and writes the base layer's cell, as `@top!` does.

`fix-a-file-binding-written-in-an-if-block-is-refused` is the same refusal of a `File` binding:
check whether one path refuses both (src/singleton_classes.js `lowerInheritedBlockCells` visits a
`SetStatement` only where its walk reaches it).

Met in the self-review of `the-call-predicates-over-to-are-shared-by-every-target`.

## Closed (2026-12-29)

Merged into `a-form-is-refused-in-one-place-and-taken-in-another`.
