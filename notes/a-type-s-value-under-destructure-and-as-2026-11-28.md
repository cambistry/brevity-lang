# A type's value: under-destructure and `as` — 2026-11-28

Builds on `type-namespaces-settled-2026-11-27.md` and the `as` clause tickets of 2026-11-28
(`an-as-clause-is-written-without-self`, `an-as-clause-destructures-the-type-s-construction`).

## Object is the only one that unwraps

An Object of one positional value and no other fields stands for that value. This makes a
single-value reply read naturally:

```brevity
obj = Object(1)     // or just (1)
val = obj           // inferred Integer
val == 1            // the value, not the object
```

A declared type never does this. A plain bind keeps the type:

```brevity
type Num(Integer)
n = Num(1)
x = n               // stays a Num
x != 1

type Point(Integer, Integer)
p = Point(1, 2)
q = p               // a copy of p, a Point
```

## Fields are read by destructure, including under-destructure

Superseded by `a-type-value-destructures-only-by-spread-2026-12-05.md`: a type's value is destructured only from its spread.

```brevity
x, y = p                        // (Integer, Integer)
x Integer, y Integer = p        // the same, typed
x Integer = p                   // under-destructure: the first positional
x = p as Integer                // the same
```

A typed bind or `as` to the type of the first positional field reads that field.

## A declared `as` takes precedence

```brevity
type Point(Integer, Integer) {
  as Integer = (p) -> {
    x, y = p
    x * y
  }
}
```

With `as Integer` declared, `x Integer = p` and `p as Integer` call it: the under-destructure
gives way to the presentation. A full destructure (`x, y = p`) still reads the fields.

## No clause converts its own param to its own type

Inside `as T = (v) -> …`, `x T = v` or `v as T` would call the clause itself. That is a compile
error, not recursion: programmatic recursion makes no sense in a presentation.

## An arity-1 type can't present itself as its field's type

Superseded by `spread-reads-a-type-s-fields-2026-12-05.md`: the clause reads its field by `...`.

```brevity
type Num(Integer) {
  as Integer = (num) -> …   // compile error
}
```

The clause has no way to read its one field without calling itself, and wrapping a value in a
type and unwrapping it to the same type mustn't give something different. So on a type of one
field, `as T` where `T` is that field's type does not compile. A one-field type's typed bind to
its field's type is always the stored value: `text Text = lines`, `lines as Text`.

Consequence: `type Markdown(Text)` (`file-views-and-codecs-2026-11-27.md`) can't present
`as Text` as its body. The body needs a named view (`md.body`; `type-views-get-and-put-2026-11-28.md`) or a type that isn't one
Text field. Arity 2 and up is unaffected.

## Status

Not built. Today `text Text = ls` on a `Lines` binds the whole value typed as Text, and
`ls as Text` fails ("Cannot render Lines as Text"). Ticket:
`a-type-s-value-is-read-by-under-destructure-unless-it-presents-as`.
