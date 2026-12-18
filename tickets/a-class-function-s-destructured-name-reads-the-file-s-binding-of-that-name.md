---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-class-function-s-destructured-name-reads-the-file-s-binding-of-that-name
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

## Done

`src/outer_reads.js`: a body's locals took its binds' names (`Assign`, `TypedAssign`, `RefDecl`)
but not a destructure's, so `b` of `a Integer, b Integer = pair()` was marked an outer read of the
file's `b`. A `DestructureAssign`'s or `ListDestructure`'s names are now among them. The param
case (`@add = (k Integer) -> …` beside `k = Box()`) already reads the param on `main` 2bfac507;
the test covers it.

Test: `__tests__/classes/class_function_locals_beside_file_bindings.test.js`, on js, erlang, rust
and browser: a destructured name, a bound one, a param, a read of the file's binding, a list
destructure, a destructure in a lambda in a class function, and one before a guard.

### Probed

| Shape (in a class function, beside a file binding of the name) | main js | main erlang | main rust | branch js | branch erlang | branch rust |
|---|---|---|---|---|---|---|
| `a Integer, b Integer = pair()`, `return a + b` | error (reads the file's `b`) | error | cargo: `&BigInt + &Value` | 3 | 3 | 3 |
| a bind, `b Integer = 5` | in the same script: error | error | refused | 6 | 6 | 6 |
| a param `k` | 〃 | 〃 | 〃 | 9 | 9 | 9 |
| the file's `b` read (`b.get()`) | 〃 | 〃 | 〃 | 20 | 20 | 20 |
| `[x, y] = [3, 4]` beside a file `y` | error | error | cargo | 7 | 7 | 7 |
| a destructure in a lambda in the function | 〃 | 〃 | 〃 | 3 | 3 | 3 |
| a destructure before a guard | 〃 | 〃 | 〃 | 2 | 2 | 2 |

(On `main`, each script fails whole: the first through its destructure, the second through `listed`.)
A file handler's destructure of a file-bound name (`@top = { a Integer, b Integer = pair() }`) is
refused on both ("Cannot re-bind 'b' inside a function"), by the re-bind rule: as wanted.

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `program: a class function's destructured name beside a file binding of it`
