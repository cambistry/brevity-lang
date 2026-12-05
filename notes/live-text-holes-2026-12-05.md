# `{{ }}` beyond element content — 2026-12-05

Settles what `scoped-styles-2026-11-09.md` left open ("`{{ }}` beyond element content:
attribute strings, string literals, and the `&Text` slot rule"). Decided with the user on
2026-12-05.

## Decisions

- **One rule for text.** A `{{ expr }}` hole is live wherever text is written: element
  content, a quoted attribute value, a `""` literal, and `=` fenced text (which reads as a
  `""` literal). A `-` fence stays raw, and a `{{` in a fenced comment is comment text.
- **A literal with a hole is a live `&Text`.** One hole makes the whole string live. `#{ }`
  stays the snapshot form, and one literal can mix both; a snapshot part is read once, as the
  string is made.
- **A published derived cell:** `@label &Text = "Count: {{ @count }}"` is a read-only
  reference cell, and `@label = "Count: {{ @count }}"` means the same (the type is
  inferred). `@label Text = "…{{ }}…"` and `@label *Text = "…{{ }}…"` are compile errors.
  `@label = -> "…"` stays a handler.
- **A function's reply:** `@template = -> "intro {{ pl }}"` replies a live `&Text`. A
  `&Text` slot subscribes to it. Coercing a `&Text` value to `Text` reads it once (a copy).
- **`<style>` children** take `&Text` as any element's children do
  (`List of (Text | &Text)`), so CSS can be live.
- **A hole's expression is lexed as an expression,** so a string in it is a string:
  `{{ "}}" }}` interpolates the two characters `}}`, and the hole ends at the `}}` that
  closes it.
- **Escapes:** a literal `{{` is written `\{{`, as in element content; an unclosed `{{` is
  an error.

## Quoted attribute values

A quoted attribute value is XML text, as element content is: the same holes, `#{ }` splices
and escapes (`\\`, `\{`, `\#{`). With a hole, the whole value is one hole closure; without
one, the splices are read once into a plain string.

A snapshot inside a live value is read once, as the value is made, though the closure re-runs
the whole string on each change: a `#{ }` that reads a cell that changes (itself or through a
call) is kept, as below. An event handler attribute takes `{ … }`, not a quoted value with
holes.

## A snapshot of a changing cell

A hole closure reads only its actor's state, so it keeps a snapshot in state of its own: a
hidden `*Text` cell per such `#{ }`, which the string reads in its place. Where the string is
made, the cell is written with the snapshot's text just before the statement that makes it,
so the string replays with the new text. A hole's address is that of where it's written, not
of each making: a string made again (a function run again, an element built again) reads
again, and every holder of that hole sees the newer snapshot.

- Bound to a name at the actor's level, it is made as the actor starts: the cell starts with
  the snapshot's text.
- Replied by a function (`@t = () -> "… #{ x } {{ n }}"`), it is made at each call; a call of
  it in its own actor, a read of its hole, makes it where the call is.
- Keeping the snapshot writes only the string's own cell: making the string isn't a write of
  the actor's, and a function that makes one needs no `!`.

## String literals and `=` fenced text

A live string is lowered to a hole closure, an actor function `@N`, as an element's `{{ }}`
is, so the existing replay machinery serves it on every target: a cell write replays each
function that reads the cell. A lambda doesn't replay (only actor-level functions are
replayed on a write), which is why it isn't a lambda.

- Bound to a name, at the actor's level or in a function, the name is the hole: a read of it
  as `Text` reads once (decision 2's coercion), and an element's hole that names it is it.
- Written in an element's content or attribute, it is that hole.
- Like a hole, it reads only its actor's state: a name local to where it's written is
  refused.
- **Joined** with other text (`label + "!"`, `"a {{ n }}" + b`), the join is live: a hole of
  the whole join. A named operand is read in it as `#{ }` reads, as Text.
- **A class's `&Text` param** subscribes to one passed to it (written in place, by name, or
  joined), as to a cell: the instance is kept with the hole's subscribers and told each replay
  (js: the `{host, cell}` handle naming the hole; erlang: an `{inproc, …}` entry in the hole's
  `cell_subs`, evaluated with `bv_hole_value_`; rust: `inproc_cell_subs` under the hole's op).
- **A function whose whole body is a live string** replies its hole's address, tagged `&Text`
  on the wire (as a granted cell's address is), so a caller can subscribe to it. In its own
  actor a call of it is a read of the hole, as a name bound to one is. Its hole can't read a
  param, so a function with params that replies one is refused.
- **Published**, `@label = "Count: {{ n }}"` (or `@label &Text = …`, the type written out) is
  a derived cell: the public function `@label` whose value is the string. A read of it answers
  the text now; it replays to its subscribers on each change, as any subscribable function
  does. `@label &T = …` for any other `T`, or with no hole, is refused; `@label *Text = …` is a
  cell of Text and refused; `@label Text = …` isn't a form.
- **A function's `&Text` param** takes one (written in place, by name, or a function's reply)
  as it takes a cell: the hole's address, granted for reads (src/entry_grants.js), tagged
  `&Text`. Each read of the param is a `$get` to that address, and a hole answers `$get` with
  its value now, as it answers a `$sub`'s first reply. A function's `&` param of another type,
  or one that takes a value, refuses it.
- Anywhere else (a value in a structure) it would be a `&Text` value each reader must
  dereference, and is refused.
