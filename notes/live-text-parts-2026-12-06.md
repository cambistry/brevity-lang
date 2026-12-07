# A made live string is its parts — 2026-12-06

Decided with the user (ticket `a-live-string-made-by-a-function-keeps-its-own-snapshot`).
Supersedes, in `live-text-holes-2026-12-05.md`: "A snapshot of a changing cell" (the hidden
`*Text` cells), and, under "String literals and `=` fenced text", that a live string is one hole
closure wherever it's made, that a function replying one replies its hole's address and takes no
params, and that a quoted attribute value with a hole is one hole closure. The rest stands.

## The rule

A live string has two kinds of part: `#{ expr }`, interpolated once, as the string is made; and
`{{ expr }}`, live. At the actor's level a string is made once, as the actor starts. In a function
it is made at each call, and each making is its own value, with its own fixed text.

```brevity
count *Integer = 1
greet = () -> "#{ count } then {{ count }}"
\ a = greet(): "1 then " and the hole {{ count }}; after count <- 2, a reads "1 then 2"
\ b = greet(): "2 then " and the same hole; making b doesn't touch a
```

## Decision

- **A made string is its interpolated text plus bare holes.** A `#{ }` is interpolated into the
  text as the string is made: it is no hole and keeps no cell. Each `{{ }}` is a hole of its own,
  an actor function, whose address is that of where it's written, the same for every making (it
  reads only actor state).
- **Its value is its parts**, as an element's children are (`List of (Text | &Text)`): the
  holder subscribes to the holes and joins the parts itself. Nothing is stored per making, so
  nothing outlives its holders: a hole lives as any hole does, and a subscription to it lasts
  until its `$unsub`.
- Making a live string writes nothing: no `!`.

## Where it goes

- **Read as `Text`** (a `Text` bind, a `#{ }` of it, a `&Text` function param's read): its parts
  joined, each hole's value now.
- **A class's `&Text` param** subscribes to each hole, and its handler hears the parts joined,
  once every hole has answered and on each change.
- **A function's reply:** its parts, tagged by position, `Text` for a text part and `&Text` for a
  hole: `re: [['intro ', '#<:template:@0>']], ty: [['Text', '&Text']]`. Its `#{ }`s may read its
  params; its holes may not.
- **Element content:** a string written in place, or a call of a function with no params that
  replies one, is its parts among the children, `['intro ', '#<:template:@0>']`, each typed as a
  child is. A name in a hole (`{{ label }}`) stays one hole that reads it as `Text`.
- **A quoted attribute value** with a hole is its parts the same way, typed per position:
  `class: ['box ', '#<:live:@0>', ' big']`. One hole and nothing else is that hole. The host
  subscribes to each hole and sets the attribute to the join.
- **At the actor's level** a string is still one hole closure, as it's made once: its `#{ }`s
  that read a cell that changes are kept in plain bindings made as the actor starts.

## On each target

A hole part has to be told from a Text part in a program: js holds it as a `_BvHole`, erlang as
`{bv_hole, Address, Op}`, rust as `{"%hole": address, "%op": op}`. On the wire it is its address;
a Text part is escaped as any Text is, so a literal `#<` in one is `\#<`.

## Open

- A made string from another actor, joined here: each hole read by `$get` to its address. Not
  yet exercised by a test.
- A join with a local name bound to a made string (`s + "!"` in a function) is read as Text.
