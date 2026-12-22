# Untyped op and re are suspect — 2026-11-27

Decided in discussion: "Any op/re traveling without type info is highly suspect."

**Made a rule 2026-12-02 (the user):** "An op with args and no ty is malformed plover. Needs to be
fixed from that end." The sender tags, and that includes the messages a program sends itself (an
own call, a view, a peer, a lambda). A receiver unpacks by the tags alone, never by looking at the
values (`object-model-2026-12-02.md`, The wire).

## Rule

- A message whose `op` carries args, and a reply whose `re` carries values, carries `ty` for them.
  A bare op (`op: 'get'`) or an empty reply (`re: []`) has nothing to tag.
- The tag is the value's type as the sender knows it: a declared cell or param type, a typed
  local, a function's one known return type. `Anything` is a claim of nothing. A receiver that
  checks types (a public `$set`, a typed param) refuses it, so `Anything` is not a placeholder
  for a type the sender could know.
- An untyped `op`/`re` in generated code or in a test's expected output is a defect until shown
  otherwise, not a style choice. Tests assert the exact reply, `ty` included, so a test expecting
  no `ty` records the gap.

## Exempt: protocol records (2026-12-01, the user)

Records of the runtime's own protocol travel untyped, as data: `$extend`'s record (its table),
the hydrate and capture acks, and a delegated (`as`) message. Their shapes are fixed by the
protocol, not declared by a program. Everything else is under the rule: the host's services'
replies (File's), a template element's `$new` args, a `$get` of an unknown label (its `null`,
tagged `null`).

## An element's `$new` (2026-12-03, the user)

Its arg's `ty` gives each value its own type: a Text child or attribute is `Text`, a hole its
function's signature, a nested element the host's class it was made as. `children` is typed per
position, one type per child, as an arg list is:

```
{ op: [[{ children: ['hi ', '#<:@0>', '#<HTML:span:3>'], class: 'x' }], '$new'],
  ty: [[{ children: ['Text', ['%f', { re: ['Text'], writes: false }], 'HTML:span'], class: 'Text' }]],
  to: 'HTML:div' }
```

A Text child goes on the wire escaped, so the host tells a Text from an address by its type,
never by its look: a Text reading `#<…>` stays text. A hole's reply is typed by the actor's
cells, as an untyped bind is.

## Cases that motivated it

- An actor's write to its class block's inherited public cell went out with no `ty`, then was
  relayed to the base, whose `$set` arm refused it: the write was silently lost (js).
- A write to a cell held by a parent class in another file was tagged `Anything` on every target.
- A reply of a call to an own function (`return f()`) went out untagged, though `f`'s return type
  was known; the same value through a typed local was tagged.

## Open

- Which runtime paths still send an untyped `op` or `re`, and which tests expect one.

## Implemented (2026-12-02)

- A receiver refuses an op with args and no `ty`, whoever sent it (`ex: schema_required`); the
  test harness's `test: { op }` included. Nothing unpacks an untagged arg list by its values:
  every target's `pack` reads one as all positional.
- JS: an in-process message is tagged where it's sent: a call to the actor itself, to a child,
  a `set` or `<|` on an actor, a subscription's replay (its stored tags). Its args are tagged as
  made (`BvObject.argsTy`); the named ones are known by a mark the generated code puts on the
  object it builds for them (`_bvNamedArgs`), and an actor by its class's maker tag. A reply's
  tags travel with its values to where they're unpacked.
- Erlang and Rust: an own call runs its handler directly, not as a message; it splits its args
  by the function's own shape (whether it takes named params), and its reply by the reply's tags.
- A reply whose type the compiler can't tell is tagged by its values as made, by its known shape
  (an early return's, a lambda's).

