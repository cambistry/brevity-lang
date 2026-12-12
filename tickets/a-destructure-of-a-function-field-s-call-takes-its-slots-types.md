---
created: 2026-12-09
---
# A destructure of a function field's call takes its slots' types

Found working `a-function-field-built-here-holds-the-function-not-its-address`. A destructure of
a call through a function-typed field gets no type for its items from the field's function type,
on `main` too:

```brevity
term S(Integer, g: () -> (n: Integer))
named = { return n: 7 }
@go = {
  s = S(0, g: &named)
  :n = s.g()
  return n
}
```

refused: "'n' needs a type: nothing gives its slot one. Write it: 'n T'". `:n Integer = s.g()`
compiles and replies 7 on every target. Want: the field's type `() -> (n: Integer)` gives the slot
its type (src/validate.js `destructureSlots`), as an instance's call's reply does.

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `a destructured slot of a function field's call`
