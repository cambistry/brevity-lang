---
created: 2026-12-29
---
# Fix: a term of a `use`'s name compiles

Left by the review of `a-header-param-typed-by-a-type-its-own-body-declares-compiles` (2026-12-29),
whose decision (the user, 2026-12-19) refuses a `use`'s name bound again by any binding.

Problem: this compiles, on `main` and on `t/the-compiler-refuses-what-doesn-t-fit`:

```brevity
use P = "./p" as { f () -> (Integer) }
term P(Integer)
```

`checkUseShadows` (src/validate.js) looks only at classes and actors.

## Expect

1. **A type declared with a `use`'s name is refused,** a term at any depth included, in the words a class's
   gets: "'P' is bound by 'use' in this file, so it can't be bound or assigned again here".
   Ask what else binds a name the check doesn't see.

Tests: a `front` test of each refusal, in `front/classes/header_types.front.test.js`.
