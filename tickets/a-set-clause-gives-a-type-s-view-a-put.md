---
created: 2026-11-27
---
# A `set` clause should give a type's view a put, written on a cell with `<-`

Design: `notes/type-views-get-and-put-2026-11-28.md`.

```brevity
type TicketFile(Text) {
  body = (doc TicketFile) -> Text
  set body = (doc TicketFile, body Text) -> TicketFile
}

doc2 = TicketFile.body(doc, "# New\n")    // put: a new value
md *TicketFile = TicketFile("# T\n")
md.body <- "# New\n"                      // md <- TicketFile.body(md, "# New\n")
md.body!("# New\n")                       // the same, by the automatic !
```

Today: a type's block holds entries; `md.body` on a cell is `TicketFile.body(md)`. `set` and
`self set` in a type's block are parse errors (`a-type-s-block-declares-no-set`). `<-` on a
dotted name isn't a form.

Want:
- `set name = (v T, p P) -> T` in a type's block is a second clause of the entry `name`: a put.
  It is called like any clause, `T.name(v, p)`.
- On a cell of the type, `x.name <- p` is `x <- T.name(x, p)`.
- Compile errors: a `set` with no one-param entry `name`; a `set` not of the form `(T, P) -> T`
  where `P` is the get's return type; `set x` where `x` is a field of the type; `<-` on a
  dotted name whose entry has no `set`; either on a plain value (not a cell).
- A put that fails fails the write; the cell keeps its value.
- `set =` and `self set =` stay parse errors.
- Every target.

Out of scope: element writes through a view (`element-writes-derive-from-a-view-s-get-and-put`).

## Decisions (2026-11-28)

- **`set` is a qualified overload.** `set name = (…) -> T` is written with `=`, not `<<`, and is
  a clause of the entry `name` tagged as its put, so a cell's lowering finds it. Overloading a
  type's entries with `<<` stays `an-entry-of-a-type-s-block-is-overloaded-with-append`.
- **The put's shape is the programmer's.** Its first param is the current value (untyped or
  `T`); the params after it are what is set, and should be typed; every reply is the whole
  updated `T`. What follows `<-` is the put's params after the current value, written as a
  call's args: `set field = (curr, a: Integer, b: Text)` is written `t.field <- a: 1, b: "s"`.
- **`<-` on a dotted name without a `set` is a compile error,** a field included
  (`i.count <- 3` compiled as an actor's cell write and failed at runtime).
- **Out of scope:** `x.view.field <- v` (an update).
- **A field may have a `set`.** `type A(t: Text) { set t = (a A, t Text) -> A }`: its get is
  the field read, and `a.t <- v` on a cell calls the put. Without one, `a.t <- v` is an error.
- **Out of scope:** the automatic `!` for named fields
  (`a-named-field-has-an-automatic-bang-on-a-cell`).

## Done (2026-11-28)

- Parser: in a type's block, `set name = …` is the entry read after it, tagged as a put.
  `set =` and `self set` stay errors.
- `src/type_namespaces.js`: a put is its own function of the type (`T__set_name`), paired with
  its get or a named field. `T.name(…)` and a sibling's `name(…)` call it when given its number
  of args. On a cell, `x.name <- …` writes through it, with what follows `<-` as its args after
  the current value; `x.name!(…)` uses it when there is one. Errors: no entry or named field to
  put; a get of more than one param; a put not taking the value first or not giving the type
  back; `<-` with no set, on a value, with args that don't fit, or of several values on an
  actor's field.
- A cell set from a call to the actor's own function holds the reply read into the cell's type
  (`src/as_check.js`), on every target; it held the whole reply before.
- Rust: a field read passed to a type construction is a Value; a type of one positional field
  reads as itself before as a sole reply.
- Tests: `__tests__/types/type_views.test.js`; a cell set from a call in
  `__tests__/operators/set.test.js`.
- Filed: `a-named-field-has-an-automatic-bang-on-a-cell`, `an-as-in-a-type-construction-s-arg-is-checked`.
