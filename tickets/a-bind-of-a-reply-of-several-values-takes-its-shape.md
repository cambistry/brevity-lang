---
created: 2026-12-07
---
# Q: does one name bound to a reply of several values take the tuple?

From `a-bind-of-a-value-nothing-types-is-a-compile-error`.

Today: a bind with no type of a call whose reply isn't one positional value failed at runtime ("'x':
the destructure got 2 values for 1"); it is now refused at compile time ("'x' needs a type"):

```brevity
twoValues = { return 1, 2 }
oneNamed = { return a: 1 }
x = twoValues()       \ refused
y = oneNamed()        \ refused
r = b.named()         \ on an actor, `@named = () -> v: 1`: refused
x = t.pair()          \ a dependency's `pair () -> (x: Integer)`: refused
```

By notes/tuple-is-a-form-2026-12-07.md, one name bound to a tuple written out binds the tuple
itself, typed by its shape (`a = (x: 1, y: 2)`).

Expect: not decided.

Decide: should one name bound to a reply of a known shape bind it the same way, typed `(Integer,
Integer)`, `(a: Integer)`? Or is a reply of several values never bound whole, as `x T = t.pair()` is
refused ("returns only named fields")?
