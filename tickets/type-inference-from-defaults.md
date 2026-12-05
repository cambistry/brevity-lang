---
created: 2026-12-04
commit: https://github.com/cambistry/brevity-lang/commit/846a3ad123a682cfa02ebd6ec9b0645c98579a93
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

## Decision (2026-12-04)

- **Spelling:** `(x = 1)` positional, `(state: = "complete")` named: each takes its type from
  its default. `state: "complete"` is a matched value (`values-in-params-for-overloads`), never
  a default.
- **A default that isn't a literal gives its type too** when it can be inferred, as an untyped
  bind takes its value's: `(a Integer, b = a + 1)` makes `b` an Integer. It stays an error only
  when the type can't be inferred.
- **A type's named field takes its type from its default:** `type Prefs(size: = 12)`. A
  positional field keeps its type written.
