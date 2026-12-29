---
created: 2026-11-27
---
# Design: generic one-field types

From `notes/file-views-and-codecs-2026-11-27.md`, open question on `type TicketFile Markdown[TicketMeta]`.
Not in the file-views build sequence: the board writes a concrete `type TicketFile(Text)`
(`notes/type-views-get-and-put-2026-11-28.md`).

Today: a parameterised type with a block is a compile error until designed
(`notes/type-namespaces-settled-2026-11-27.md`, "Not in this pass").

Expect: a form like this one, its spelling not decided:

```brevity
type Markdown[M](Text) {
  front_matter = (doc Markdown[M]) -> M
  set front_matter = (doc Markdown[M], fm M) -> Markdown[M]
}
type TicketMeta(status: Text?, created: Text?)
type TicketFile Markdown[TicketMeta]
```

Decide:

- The spelling of a type parameter on a one-field type (`Markdown[M](Text)` is invented).
- Whether `type TicketFile Markdown[TicketMeta]` is an alias of the instantiation or a nominal
  type that keeps Markdown's entries.
- How the type is written in its own entries' params (`doc Markdown[M]` above).
