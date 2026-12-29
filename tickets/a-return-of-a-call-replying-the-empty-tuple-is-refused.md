---
created: 2026-12-26
---
# Fix: a return of a call replying the empty tuple should reply it

Found in the design of notes/map-and-collection-literals-2026-12-26.md.

Problem: on `main`,

```brevity
@a = {
  f = () -> ()
  return f()
}
```

is refused: `Cannot use result of 'f' as a return value — '()' is not a value`. `...t = f()`
takes the same reply apart, rightly.

Expect: a call standing as the whole reply passes its tuple on
(notes/every-name-is-typed-2026-12-08.md, notes/tuples-don-t-nest-2026-12-24.md "What stays"): `@a`
replies the empty tuple, as `@a = () -> ()` does. Tested on every target.

## Closed (2026-12-29)

Merged into `rust-a-local-function-s-reply-is-lost-or-doesn-t-build`.
