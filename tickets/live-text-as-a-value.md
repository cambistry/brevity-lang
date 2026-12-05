---
created: 2026-12-05
commit: https://github.com/cambistry/brevity-lang/commit/2a9f7ee18229a4f47c8bfae533671085e3f68ff0
---
# Live text as a value: replies, `&Text` params, joins

Split from `live-text-string-literals`, which lands a live string (a `""` literal or `=` fence
with a `{{ }}` hole) where text is live (an element's content or attribute, or a name bound to
it, read once as `Text`) and refuses it anywhere else. Design: `notes/live-text-holes-2026-12-05.md`;
the decisions are the user's, 2026-12-05.

**Want** (decided):
- `@template = () -> "intro {{ n }}"` replies a live `&Text`; a `&Text` slot subscribes to it,
  and coercion to `Text` reads it once.
- A class's `&Text` param subscribes to a live string passed to it, written in place
  (`Watcher("n={{ n }}")`) or by name (`Watcher(label)`).
- A function's `&Text` param takes one too (today a function's `&` param takes only a granted
  cell address; a plain `Text` is refused there).
- Joining a live string with other text gives a live string (the ticket's **Want**).

**What's there:** a live string is a hole closure, an actor function `@N`; written in place, its
value would be the hole's address (`#<:f:@0>`). Each reader of a `&Text` value must dereference
it: read once (a call, or `$get`) or subscribe (`$sub`).

**Found:** on js, a class's `&Text` param subscribes through the `{host, cell}` handle a cell
uses: passing `{host: this, cell: 'f:@0'}` (the hole's address below the actor) made
`sub t, …` hear each replay. Erlang and rust subscribe a class to a cell in-process
(`cell_subs` / `inproc_cell_subs`, delivered at the cell's set site with the cell's value) and
have no route to a function's replays: that is the port's work.

**Tests,** on js, erlang and rust: a class's param hears each replay; a reply subscribed to
replays; a reply read as `Text` reads once; a join is live.

## Scope (2026-12-05)

Lands: a class's `&Text` param subscribes to live text (written in place, by name, joined), on
js, erlang and rust; a function whose whole body is a live string replies its hole's address,
tagged `&Text`, which a caller can subscribe to, and in its actor a call of it reads the hole;
joins are live. A function's `&Text` param (an item I added to **Want**, not one of the
decisions) needs a hole to answer `$get` on every target: `a-function-s-text-ref-param-takes-live-text`,
in Inbox. Until then a live string there is refused.
