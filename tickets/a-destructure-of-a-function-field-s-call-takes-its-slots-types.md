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

## Rechecked 2026-12-15

Fixed on `main` (7be6f761): its repro gives the wanted result on js, erlang and rust. No test in the suite covers it. The one runtime test writes the slot typed (`:n Integer = s.g()`, `packed_replies.test.js:77`). Wants: the untyped `:n = s.g()`, replying 7.

What remains is test-only. `run-the-reply-shape-report-s-programs-in-the-suite` would cover most of it.
