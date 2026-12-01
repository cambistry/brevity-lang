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

## Decisions (2026-11-29)

- **A `File[C]` is written as a cell of `C`,** by `notes/type-view-chains-2026-11-29.md`:
  `columns.lines <- xs` needs `set lines`; `columns.lines!(xs)` comes free; a chain through it
  is one versioned read, put, write, under one version check.
- **`sub` is in this ticket:** `sub columns, (ls List[Text]) { … }` pushes each change, read
  through `C` at the handler's param type (`File.sub` underneath).
- **A missing file reads as `null`** (`file-should-be-a-host-actor`), so `columns ?? …` works;
  a typed bind of it fails as any bind of `null` does.
- **Every target speaks to opre's one File host** (in JS); no target has a file-system runtime.
- **Making a `File[C]` sends one `$new`** (option (a)): the host's address for the path, with
  the static type `C` on top. Not "no message at the binding", as the file-views note had it;
  `evaluate-path-derived-file-addresses` weighs the alternative.

## Done (2026-11-29)

- **Parser:** `X[C](…)`, a construction given the type of what it holds; `X[C]` without args is
  an error. A type is a name's, so `x[0]` stays a subscript.
- **`src/type_namespaces.js` (`lowerFileViews`):** a name bound to `File[C](…)` (a file's cell or
  a local) is lowered, per statement, through a local cell of C made from the File's `read`:
  typed binds and view reads read through it; `<-` and `!` on a part (and chains) write the
  cell, then `write!(text, if: version)`, failing with `conflict`; `f <- v` writes v's text with
  `$set`; a destructure takes the content positionally, metadata by name; `sub f, (x T)`
  subscribes to `read` and reads each change as C, then T. C must be one Text field; the type
  must be given to a service's construction. `File[Text]` is plain `File`. A `Fail` node fails a
  handler with a reason, on every target.
- **Fixed on the way:** a built-in method's name on a value of a declared type with an entry
  of that name (`ls.lines`) reached Text's built-in, not the entry; a typed bind inside a `sub`
  or lambda body didn't know the body's cells or params (`src/type_value_reads.js`); js
  self-sends took ids from the wire sequence, so js numbered its sends unlike erlang and rust
  (they use `#localId`); erlang string literals held raw line breaks, which re-indenting broke
  (`Text.split(t, "\n")` failed there); rust destructured a call's reply by name, positional
  items included.
- **Not here:** `f ?? default` on a missing File (with the Dir and bracket work); the conflict
  when the file changes between the read and the write is tested against the host in
  `__tests__/opre/files/` (a stale version) and against a stand-in host in
  `__tests__/services/file_views.fs.test.js` (the host saying `conflict`). Filed
  `an-own-call-s-reply-as-a-built-in-s-arg-is-read-as-its-type`.
- Tests: `__tests__/services/file_views.fs.test.js` (every target); a File of a type in
  `__tests__/opre/files/`.
