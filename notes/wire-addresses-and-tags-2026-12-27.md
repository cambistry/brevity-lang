# Wire: an address's two parts, and tags for mixed tuples — 2026-12-27

Discussed with the user, 2026-12-27. Nothing here is decided: these are leanings, to be settled
before any runtime changes. Builds on `wire-addresses-lead-with-ampersand-2026-12-10.md`,
`wire-text-and-addresses-2026-11-27.md` (the type decides, not the content),
`wire-untagged-scalars-2026-12-09.md`, `wire-op-args-bracketed-re-collapsed-2026-12-11.md`,
`bare-is-outside-self-2026-12-24.md` and `every-call-is-a-message-2026-12-24.md`.

## An address has two parts

An actor, and what is inside it: a function (a value an actor holds is one too, read with no
args). Either part may be empty, which gives four cases:

| | actor | inside |
|---|---|---|
| self, a function | (self) | `nested:fn` |
| remote, a function | `path:to:remote` | `nested:fn` |
| self, as an actor | (self) | (none) |
| remote, as an actor | `path:to:remote` | (none) |

An actor called as a function (a construction) is the "as an actor" row with args.

The op is a thing **inside** an actor, not an actor of its own. The actor is the transactional
unit, and op chaining needs an actor context to run in. Talking to endpoints directly, with
payloads and no op, was considered and rejected: it would upend the execution model and lose
both.

### Spelling: a string (leaning)

```
self, a function:     "::nested:fn"
remote, a function:   "path:to:remote::nested:fn"
self, as an actor:    ""
remote, as an actor:  "path:to:remote"
```

`::` splits the actor from what's inside it. A name holding `:` is quoted (`'a:b'`), so the split
is unambiguous. This form is preferred for readability and compactness.

### The alternative: a term

```
term Address(Text, Text)
["", "fn"]  ["remote", "fn"]  ["", ""]  ["remote", ""]
```

Empty strings, not nulls: no trailing-null compaction, so no tuple collapse. The term makes the
two parts structural and types an address without ceremony. It was set aside because it is less
readable, and because it doesn't remove the tagging problem below: any term built over Text has
it.

## Tagging a mixed tuple

A tuple of only inferable scalars needs no `ty` (`re: ["a", "b", "c"]`). One slot that the
payload can't name makes the whole `ty` necessary:

```
re: ["a", "path:to:actor", "c"]   ty: ["Text", "&Type", "Text"]
term Count(Integer)
re: [1, 51]                       ty: ["Integer", "Count"]
```

### `%`: infer this slot from its payload

```
re: ["a", "path:to:actor", "c"]   ty: ["%", "&Type", "%"]
re: [1, 51]                       ty: ["%", "Count"]
```

`%` joins the wire's meta tags (a union is `['%or', …]`). All slots inferable: no `ty`. A `ty` of
all `%` should be refused, not kept as a second spelling of none.

What a payload can name is a closed list: a JSON string is Text, `true`/`false` Boolean, `null`
null, an integer Integer. A whole Float sent as `2` would read back as Integer: either a Float is
always tagged, or a runtime never sends a whole Float bare. A term over a scalar (`Count`) is
never inferable.

### The last tag repeats

```
re: [51, 1, 2, 3, 4, 5]   ty: ["Count", "%"]    \ a Count, then inferred
re: [50, 51, 52]          ty: ["Count"]         \ three Counts
```

### `ty` follows `re`'s shape

The collapse is `re`'s, and `ty` follows it. A one-value reply: `re` is the value, `ty` its tag
(`re: 51, ty: "Count"`), today's `[T]` to `T`. A reply of several values: `ty` is a list, its last
entry repeating; `["Count"]` stands for `["Count", "Count", "Count"]` and never collapses to
`"Count"`. Its shape is meaningful:

```
term Point(Integer, Integer)
re: [1, 2]             ty: "Point"      \ one Point
re: [[1, 2], [3, 4]]   ty: ["Point"]    \ two Points
```

A List is one value, its `ty` the List's own tag, so `re: [50, 51, 52]` as one List stays apart
from three Counts. An op's args read the same way. Where a tuple has named values, the named block
is last in both `re` and `ty`, and the positional tags repeat up to it:
`re: [1, 2, { a: "x" }], ty: ["Count", { a: "Text" }]` types `2` as a Count.

## An address's tag: `&`

`*` was auditioned at the wire level (the page tags an address `'*'` today, `hostTag`). `&` is
preferred: it reads as a reference in Brevity (`&f`, `&Text`), where `*` means a cell
(`n *Integer`).

`&Type` is an address whose interface is `Type`'s, as its service document gives it. Beyond
telling an address from Text, it serves a check where it arrives (a param declared `Box` refuses
`&Counter`) and picks an arm where a union or `Actor` slot narrows.

Bare `&` is `Actor`: an address with an empty interface. It is held, passed on, compared, relayed,
and asked what it is (`$as`), and the reply's `&Type` narrows it. No op is promised: a call of an
`Actor` value is sent `$new` (`every-call-is-a-message-2026-12-24.md` decision 3), and an actor
with no such op replies `unhandled`. In a dynamic graph of actors, a new peer arrives this way and
can be routed before anything is known about it; it can't be sent an op the compiler accepts
until it's narrowed.

## Open

- The address spelling: the string (leaning) or the term.
- The actor part: absolute, or resolved outward from self (`bare-is-outside-self-2026-12-24.md`,
  its first open item).
- Self: `""`, or no `to` at all.
- An empty inside part with args: always `$new`, or `$new` spelled as the inside part.
- Whether a Float is always tagged.
