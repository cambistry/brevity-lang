---
created: 2026-12-09
---
# A class function's destructured name reads the file's binding of that name

Found working `an-untyped-destructure-should-take-a-forwarded-reply-s-slot-types`. On `main`:

```brevity
pair = () -> { return 1, 2 }
Box = *{ @get = { return 2 } }
b = Box()
Run = *{
  @run = {
    a Integer, b Integer = pair()
    return a + b                  \ `b` is read as the file's `b`
  }
}
```

js and rust compile `b` in `return a + b` as a read of the file's `b` (`outerRead("~b", 1)`):
the wrong value, silently. Erlang: "internal: a reply's value reached erlang codegen with no type".
Named `q` (no file binding of it), each replies 3. A destructure's names are locals of the body
they're in, as a bind's are (src/outer_reads.js marks the read as outer).

Tests: runtime, every target: a destructured name, and a bound one, in a class's function, beside a
file binding of the same name.

## Found (2026-12-09)

A class function's param too: `Box = *{ @add = (k Integer) -> { return k + 2 } }` beside a file
binding `k = Fwd()` reads the file's `k`; erlang: "internal: a reply's value reached erlang codegen
with no type" (found working `a-lambda-local-replying-a-call-of-several-values-on-an-instance`,
whose test names the param `m`).

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `program: a class function's destructured name beside a file binding of it`
