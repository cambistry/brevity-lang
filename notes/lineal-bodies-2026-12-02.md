# Bodies follow their arrow; `-->` opens a lineal body — 2026-12-02

Supersedes the lineal forms of `lineal-definitions-2026-11-25.md` (a concept: a line break after
`)` and a forward scan for `end#name`), `lineal-termination-implicit-return-2026-10-26.md`
(bodies ending at a blank line, `.` and bare `end` closers),
`session-2026-10-28-lineal-constructor-stars.md` and the lineal header kept in
`a-constructor-is-a-function-returning-an-actor-2026-12-19.md` (`*` / params / `*`), and the lineal singleton `**` of
`class-singleton-forms-2026-11-13.md`. The braced forms are that note's.

## A body after params follows its arrow

Wherever a function is written, `(params)` is followed by `->` or `-->`:

```brevity
f = (x Integer) -> x + 1              \ one expression
g = (x Integer) -> { x + 1 }          \ braced
@h = (x Integer) : Integer -> { x }   \ a return type comes before the arrow
over(xs) (x) -> { x + 1 }             \ a trailing block
sub n, (v Integer) -> { m <- v }      \ a subscription's callback
C = *(n Integer) -> { @get = () -> n }
*( value Integer ) -> { … }           \ the file's header
```

`(params) { … }` and `*(params) { … }` are no forms: "Expected '->' or '-->' after the params,
got '{'". A body of no params opens at its brace, `{ … }` / `*{ … }`, the same as
`() -> { … }` / `*() -> { … }`. `|v| { … }` is unchanged. A file with no header, or a bare
`*{ }` / `{ }` at its start, is the file actor's body, as before.

In a header's return type, `->` opens the body: a function-typed return is written in parens,
`(x) : ((Integer) -> Integer) -> …`.

## `-->` and its closer

`-->` opens a lineal body. It ends its line; the body starts on the next and runs, blank lines
and all, to its closer, or to the end of the file, which closes every body still open:

```brevity
@add = (
  a Integer
  b Integer
) -->
  sum Integer = a + b

  return :sum
end@add

Box = *(seed Integer) -->
  value *Integer = seed

  @bump! = (n Integer) -->
    value <- value + n
  end@bump!
end#Box
```

- **Params** in parens, on one line or one per line (the multi-line bracket's line breaks are
  its separators). `()` for none; for a constructor, `*()`, whose `-->` may start the next line.
- **The closer** starts its line and names the binding as written: `end@add` (or `end#@add`)
  for `@add`, `end#helper` for `#helper`, `end#parse` for `parse`. A silent name's dot is left
  off (`end#log` for `log.`). Any other name is an error that says which to write.
- **Inner bodies close first.** A closer for an enclosing body while an inner one is open is an
  error naming the inner one.
- **A lineal body needs a binding to name it:** `f = … -->`, `@f = … -->`, `C = *(…) -->`, `set`
  and `update`. An unbound lambda (a trailing block, an argument) uses `->`.
- **A labelled construct's own `end#label`** (`#loop repeat …` then `end#loop`) is taken by the
  construct, before the body looks for its closer.

A lineal body is read as a braced one: the same statements, tail value and replies.

## Actors

A lineal class body is `*(params) -->`, members to `end#Name`. A lineal singleton opens the
same way, `actor -->` or, as a class's layer, `^ -->`, the two spellings of one body:

```brevity
@Counter = actor -->
  count *Integer = 0
  @bump! = { count <- count + 1 }
end@Counter

B = A ^ -->
  @count *Integer = 3
end#B
```

The prefix `= ^ -->` comes with `= ^ { }` (`synonym-of-actor`), not yet built. The file's
header takes `*( params ) -->`: the rest of the file is its body.

## Why

Size picks the form: short definitions stay braced; a long one takes the lineal body, whose
closer names what it closes, as a closing tag does. The arrow makes a definition recognisable
from its header alone, so a lineal body needs no lookahead and no blank-line rules, and blank
lines inside it are free.

## Open

- A closer written with a space, `end get` / `end @get` / `end #get`, or `end(get)`
  (`lineal-closer-with-a-space`).
- `*(params) -> expression`, a constructor of one expression, is in the brief but not built.
