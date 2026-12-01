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

## Blocked

Waits on `add-a-compiler-warning-channel-and-the-warnings-waiting-on` (itself blocked on the
user: the channel's shape). Nothing is built yet (no branch). Next: once the channel lands, the
warning at each pure value before a body's last line, using the effect-free list above, with a
test per kind and one that a call mid-body gives none.
