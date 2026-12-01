---
created: 2026-11-26
---
# A pure value mid-body is dropped silently

A value written as a statement before a body's last line compiles and is discarded:

```brevity
k Integer = 1
@g = {
  1 + 2
  "x"
  k
  4
}
```

Each becomes an `ImplicitReturn` that no target emits. A call or an element mid-body is a statement run for its effect (src/parser.js, the mid-body pass), but a pure value has no effect, so it can only be a mistake (a value meant as the reply, a forgotten bind).

Question: should a pure value mid-body be a compile error ("a value here does nothing: bind it or return it")? Compare the existing rule that a `!` body's tail value is an error (src/writer_body.js).

Merged from `warn-on-an-unused-value-in-a-body`: the same gap, proposed as a warning, since a call in
the same position may be run for its effect.

- The same holds at the end of a constructor block (`C = *{ … "hello" }`), once
  `retire-constructor-return-as-findings` lands.
- Effect-free values: a literal, a lone name, a `( … )` or `[ … ]`, a lambda.
- A warning depends on `add-a-compiler-warning-channel-and-the-warnings-waiting-on`.

## Decision (2026-11-30)

A warning, not an error. It needs `add-a-compiler-warning-channel-and-the-warnings-waiting-on`
first (queued just ahead of this).

Still to settle while working it: which expressions count as effect-free (the list above is the
starting point), and whether a function body's last expression (its implicit reply) is ever
unused.

## Settled while working it (2026-12-01)

- **Effect-free:** a literal, a lone name, and a list, object, text (interpolated or not),
  operator or type construction made only of effect-free parts. A call or a member read
  (`c.val` may be a message) isn't: it may be run for its effect. A bare lambda isn't a
  statement at all. A call that writes nothing, its value discarded, is already an error
  (src/effects.js).
- **The last line:** a body's last expression is its reply, so it's used. A silent function's
  last value isn't, so it warns; so does a pure value anywhere in an actor's own block (a
  class's constructor block), which replies nothing.
- Message: "a value here does nothing: bind it, return it, or remove it", at the value's line.
