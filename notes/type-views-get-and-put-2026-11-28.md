# Type views: get and put entries — 2026-11-28

Decided in discussion. Supersedes, in `file-views-and-codecs-2026-11-27.md`: `self set`, named
presentations reached with `::`, `<!`, the Markdown body read as `self as Text`, and the open
question on an atomic create. Builds on `type-namespaces-settled-2026-11-27.md` (explicit params;
`i.label` and `i.bump!` on a cell) and `a-type-s-value-under-destructure-and-as-2026-11-28.md`.
The rest of the file-views note (typed addresses, the File protocol, versioned writes, one File
per path, globs as key focuses) stands.

## A type has no writes

A type's block holds pure functions only. It gives access and transforms, never a write. Writing
belongs to the cell, i.e. the actorization. So a type's view is two clauses of one entry:

- **a get**, `(T) -> P`: reads a part of the value;
- **a put**, `(T, …) -> T`: returns a new value with that part replaced. Its shape is the
  programmer's (below).

```brevity
type TicketFile(Text) {
  front_matter = (doc TicketFile) -> TicketMeta
  set front_matter = (doc TicketFile, fm TicketMeta) -> TicketFile
  body = (doc TicketFile) -> Text
  set body = (doc TicketFile, body Text) -> TicketFile
}

fm = TicketFile.front_matter(doc)                   // get
doc2 = TicketFile.front_matter(doc, fm)             // put: a new value, nothing written
```

Entry names are underscore_case, by convention.

## Why `set` is written

`set` mutates nothing: a `set` clause is an ordinary clause of the entry, called as
`TicketFile.front_matter(doc, fm)`. It marks the clause as the put of the same-named get, so the
pair is a lens: reading what you put gives it back, and putting what you read changes nothing.

The compiler can't infer that. A get `(T) -> P` and an overload `(T, P) -> T` need not be a put:

```brevity
type Point(Integer, Integer) {
  scale = (p Point) -> Integer
  scale << (p Point, k Integer) -> Point      // multiplies by k
}
```

Detecting the pattern would give `p.scale <- 2` the meaning "multiply". Only the author knows a
clause is a put, so the author says so.

`set` is written with `=`, not `<<`: a qualified overload, tagged as the put. Overloading
with `<<` in a type's block is a separate ticket.

**The put's shape is the programmer's.** Its first param is the current value; the params after
it are what is set, and should be typed; it returns the whole `T`. What follows `<-` is those
params, written as a call's args:

```brevity
set span = (s Span, from: Integer, to: Integer) -> Span
s.span <- from: 1, to: 4
```

**A field may have a `set`.** Its get is the field read; `a.t <- v` on a cell calls the put.

Checks, each a compile error:
- a `set` with no one-param entry or named field of the same name;
- a get of more than one param;
- a put that doesn't take the value first or doesn't return `T`;
- `<-` on a dotted name with no `set`, a field included; on a plain value; with args that don't
  fit the put.

## On a cell

| Source | Is | Needs |
|---|---|---|
| `doc.front_matter` | `TicketFile.front_matter(doc)` | the get |
| `doc.front_matter!(fm)` | `doc <- TicketFile.front_matter(doc, fm)` | any clause `(T, …) -> T` (the automatic `!`) |
| `doc.front_matter <- fm` | the same | `set` |
| `doc.front_matter.status <- "done"` | get, replace one field, put, write | `set` on the view and the field's own write |

- **`<-` on a dotted name exists only because of `set`.** The `!` form follows from the type-namespace rule
  either way.
- **A field through a view is a chain on the cell.** `doc.front_matter.status` reads through
  each get; `<-` on it writes back through each put. A put that fails fails the whole write, and
  the cell keeps its value. No `update` needed.
- **No `[]` through a view yet.** `ls.lines[1] <- "x"` and `m.view["k"] <- v` are later work;
  a whole view write (`ls.lines <- xs`) covers this sequence.
- **`as` stays read-only.** `ls[1] <- …` through `as List[Text]` is not a form.
- **`from` builds a whole value from another type** (`ls <- Lines.from(xs)`), as before.
- On a plain value (not a cell) neither `.name` nor `<-` works, as for any entry.

## Consequences

- **A Markdown body is a named view.** A one-field type can't present itself `as Text`
  (the under-destructure note), so the body is `body` / `set body`. The Editor's write is
  `tickets[slug].body <- edited`, which keeps the front matter.
- **An atomic create needs no new form.** Puts work on plain values, so a new ticket is built
  purely and written once, one unconditional write:
  `tickets[slug] <- TicketFile.front_matter(TicketFile("# #{title}\n"), (:status, :created))`.
  Several part writes in one versioned write wait for transactions.
- **No `<!`.** A merge into a view isn't in this build sequence. It returns with `update`.
- **No generics in this sequence.** The board writes a concrete `TicketFile(Text)`, not
  `Markdown[TicketMeta]`.
- **`File[C]` takes a one-field type whose field is Text.** Its raw text is read by
  under-destructure.
- **On a File, a view write is a versioned read, put, write.** That is the seam the file-views
  note's "Writes check a version" plugs into.

## Open

- A `<-` through a dotted name is a write to a dot chain on a cell;
  `investigate-dot-chains-on-a-cell-derive-a-live-cell` asks what `<-` on a derived cell means
  in general. A `set` view answers it for views only.
