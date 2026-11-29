---
created: 2026-11-27
---
# `File[C]` should bind a typed address and lower each use through `C`

Design: `notes/file-views-and-codecs-2026-11-27.md`, "What runs where" and "The file is
parameterized by what it holds", as revised by `notes/type-views-get-and-put-2026-11-28.md`; File and Dir as the host's
services: `notes/file-and-dir-are-host-services-2026-11-29.md`.
Depends on `file-should-be-a-host-actor` and `a-set-clause-gives-a-type-s-view-a-put`. Takes in
`a-write-needing-the-current-value-is-a-versioned-write` (merged here 2026-11-28).

```brevity
type Lines(Text) {
  as List[Text] = (ls) -> …
  lines = (ls Lines) -> List[Text]
  set lines = (ls Lines, xs List[Text]) -> Lines
  from = (xs List[Text]) -> Lines
}

columns = File[Lines]("./columns")
specs List[Text] = columns            // read, through Lines' as List[Text]
raw Text = columns                    // read, the stored text (under-destructure)
columns.lines <- xs                   // versioned: read, put, write if unchanged
columns <- Lines.from(xs)             // whole write, unconditional
lines, :created_at = File[Lines]("./columns")   // a destructure: values
```

Want:

- `File[C](…)` evaluates to a typed address: the File's address and the static type `C`. No
  message is sent at the binding.
- Each use lowers through `C`'s entries on the program's side. The host never runs them.
- `C` must be a one-field type whose field is Text, so `File[List[Text]]` is a compile error.
- Plain `File` is `File[Text]`.
- A destructure or typed bind is a read; binding it whole is live.
- A write that needs the current value (a view write, `columns.lines <- xs`, or an automatic
  `!` call) is `read` → `(t, v)`, the put on `t`, then `write(t2, if: v)`. No retries: on
  `conflict` the write fails with `conflict` as a propagated exception, and the file is
  unchanged. Tested by changing the file on disk between the read and the write.
- A write that replaces the whole value (`columns <- Lines.from(xs)`) is one unconditional
  `write`.

js, erlang, rust.
