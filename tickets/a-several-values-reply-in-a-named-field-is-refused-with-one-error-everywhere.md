---
created: 2026-12-12
---
# A several-values reply in a named field is refused with one error everywhere

Follow-up of `the-reply-shape-matrix-builds-through-each-target-s-compiler` (its review).

Today: a read of several values replied in a named field is refused with an error that depends on
the place. In a handler, a private function, a class's function, a guard or a braced lambda's body
it says "'pair()' replies Integer, Integer, and this takes one value"; through a lambda, and for a
call on an instance in every place, it says "A reply's 'k' has no type":

```brevity
pair = () -> { return 1, 2 }
w = () -> pair()
return k: w()          \ "A reply's 'k' has no type"
return k: bx.pair()    \ likewise, in every place
```

Want: one error by form, as decided on 2026-12-10 in the matrix ticket: a named field "… and this
takes one value", wherever it stands. The two `REFUSED` rows in `__tests__/types/reply_shapes.js`
that write "A reply's 'k' has no type" are rewritten to it, and the compile test stays green.

Also (nit): the matrix's `guard` place is `if (1 < 2) { <form> }` then the form, so only the
guarded path runs; a condition from a param would run the fall-through too.
