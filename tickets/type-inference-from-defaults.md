---
created: 2026-12-04
---
# Type inference from defaults

A param's type taken from its default, so neither is written twice:

```brevity
fn = (x = 1, state: = "complete") -> …
```

`x` is an Integer and `state` a named Text, each optional by its default.

What exists (`notes/param-default-expressions-2026-11-10.md`): a literal default already gives an
untyped positional param its type (`b = 3` is `b Integer`); any other default needs its type
written. The named shorthand `name: literal` (`(b: 3)`) is literal only, since `name: X` means a
type or a local there.

To settle:
- The named spelling `state: = "complete"`, beside the shorthand `state: "complete"`: both, or
  one.
- Whether a default that isn't a literal (`end = start + 10`) gives its type too, as an untyped
  bind takes its value's.
- The same for a `type`'s fields, whose defaults are literals (`redesign-optional-params`).
