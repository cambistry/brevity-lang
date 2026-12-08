---
created: 2026-12-07
commit: https://github.com/cambistry/brevity-lang/compare/main...t/fix-reactive-reads-through-instances-lose-subscriptions
---
# Fix: reactive reads through several instances in one file lose subscriptions

Found modelling peer sync (`notes/peers-and-types-2026-12-07.md`), js under opre. Blocks
modelling the peer mesh in Brevity.

Problem: three `Peer` instances (`one`, `two`, `hub`) each hold `Link`s to the others. A peer's
`@heard = { List.map(links) (l Link) -> { l.read() } }` is subscribed to by the peer itself
(`sub @heard, …`), and a link's `@read` is `if up { peer.get() } else { [] }`. Writes propagate
while every link is up. Then:

- Setting the hub's links to `one` and `two` down (each `Link.read` drops its dependency on
  `peer.get()`, an `$unsub`) also stops `two`'s changes reaching `one`, though `one`'s link to
  `two` is up and nothing was sent to it.
- Setting only the boards' links to the hub down leaves `one` ↔ `two` working.
- With the hub reading through its own function (`peer.forHub()`) while the boards read
  `peer.get()`, a change of `one`'s never reaches `two` even with every link up, and after the
  links come back up the peers don't converge.
- Distinct args per reader (`peer.from(via: owner)`) don't help.

Suspected: subscriptions made by different instances of one class, to one subject, aren't told
apart (ids numbered per instance, an `$unsub` matched by id and `to`), or a kept dependency is lost
when a dependency publishes during a re-evaluation. Not confirmed.

The model (js, one opre app). Driven by `host.send`: `link!`, `put!("one", "x", "v", 1)`,
`cut!`, `put!("two", "y", "v", 2)`, then `states` and `counts`; `two`'s `y@2` never reaches
`one`:

```brevity
type Entry(key: Text, value: Text, time: Integer)

Peer = *(@name: Text) -> {
  @state *List[Entry] = []
  links *List[Link] = []
  @hears *Integer = 0
  @takes *Integer = 0

  @get = { @state }
  @label = { name }
  @ups = { List.map(links) (l Link) -> { "#{l.name()}=#{l.isUp()}" } }
  @meet! = (other Peer) -> { links <- List.append(links, Link(other)) }
  @cut! = (other Text) -> { over(links) (l Link) -> { if l.name() == other { l.set!(false) } } }
  @heal! = (other Text) -> { over(links) (l Link) -> { if l.name() == other { l.set!(true) } } }

  @heard = { List.map(links) (l Link) -> { l.read() } }

  @put! = (key Text, value Text, time Integer) -> {
    take!([Entry(key: key, value: value, time: time)])
  }

  newer = (e Entry, s List[Entry]) : Boolean -> {
    same = List.filter(s) (d Entry) -> { d.key == e.key and d.time >= e.time }
    List.size(same) == 0
  }

  take! = (s List[Entry]) -> {
    now List[Entry] = @state
    fresh = List.filter(s) (e Entry) -> { newer(e, now) }
    if List.size(fresh) > 0 {
      keys = List.map(fresh) (e Entry) -> { e.key }
      kept = List.filter(now) (d Entry) -> { not List.contains(keys, d.key) }
      @state <- List.concat(kept, fresh)
      @takes <- @takes + 1
    }
  }

  sub @heard, (all List[List[Entry]]) -> {
    @hears <- @hears + 1
    over(all) (s List[Entry]) -> { take!(s) }
  }
}

\ One direction of a link: this peer's view of another. While it's down, it reads nothing.
Link = *(peer Peer) -> {
  up *Boolean = true
  @name = { peer.label() }
  @set! = (u Boolean) -> { up <- u }
  @isUp = { up }
  @read = { if up { return peer.get() } else { return [] } }
}

hub = Peer(name: "hub")
one = Peer(name: "one")
two = Peer(name: "two")

@link! = {
  one.meet!(two)
  two.meet!(one)
  one.meet!(hub)
  hub.meet!(one)
  two.meet!(hub)
  hub.meet!(two)
}
\ The hub out of reach of both boards, both ways.
@cut! = {
  one.cut!("hub")
  two.cut!("hub")
  hub.cut!("one")
  hub.cut!("two")
}
@heal! = {
  one.heal!("hub")
  two.heal!("hub")
  hub.heal!("one")
  hub.heal!("two")
}
@put! = (at Text, key Text, value Text, time Integer) -> {
  p = if (at == "hub") hub else if (at == "one") one else two
  p.put!(key, value, time)
}
@states = { return (one: one.state, two: two.state, hub: hub.state) }
@ups = { return [one.ups(), two.ups(), hub.ups()] }
@counts = { return [one.hears, one.takes, two.hears, two.takes, hub.hears, hub.takes] }
```

Expected: each instance's subscriptions are its own; ending one ends only it; with every link up
again, every peer holds the same state.

## Lands after

The branch carries the commits of two tickets in Review, which the peer test needs on rust and
js: `fix-a-call-s-list-of-records-in-a-tuple-field-replies-null` and
`fix-an-instance-s-cell-read-through-a-reference-gives-null`. Land them first; a rebase then drops
their commits from this branch. Landing this one first lands them with it.

## Done

Test: `__tests__/classes/instance_subscriptions.test.js`, green on js, erlang and rust.

- js: a held instance is messaged as `__parent` with a local id from the sender's own counter, so
  every `Link` reading one `Peer` subscribed as `(".1", "__parent")`, and one's `$unsub` ended
  another's. Local ids come from one process-wide counter (`_bvLocalId`).
- rust:
  - A class's own subscription callback, and deferred work (a dependency's republish), wait until
    no instance is dispatching; run while one was, they found it swapped out and read `null`.
    `receive` runs both down after each message.
  - A reply to a subscription's read (`__dep`) or to an instance's own subscription (`__inst:`)
    is read back as typed values, as a parent's is (`bv_in_process`); records went through in
    their wire form.
  - `return peer.get()` (a call on an instance) replies its value, as a tail call of a known type
    does; a tail call of a type not known passes its reply on. Each had replied the reply.
  - An `over` element typed with a class is that instance: calls on it go to it, not out as a
    held send. An instance call in a comparison is its one value.
- erlang:
  - A lambda in a class's constructor block (its `sub` callback) is the class's: it was an arm of
    the file actor's dispatch, calling the file's functions.
  - A writer's reply, as a lambda's value or an `over` element's, is taken as it comes: it may
    hold nothing (`hd` and `bv_object_one` failed on it).
  - A tail call on an actor of a type not known replies its one value, not the packed reply
    (`peer.label()` read `null`).
