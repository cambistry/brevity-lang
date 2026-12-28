# Self and `class`

LLM orientation: this directory covers `class`, the class of the actor the code is in, and `self`, the actor itself.

## `class`

`class` names the class of the actor its code is in. It is an error in a plain file, which nothing builds; in a factory file (one with a `*( … ) -->` header) it is the file's own class. It stands in three places:

- As a type: `@peer *class | null = null` is a cell holding another actor of the same class, or null.
- As a constructor: `child class = class(rest)` makes a new actor of the same class.
- As a value: `@kind = { class }` replies the address of what builds the actor.

Two actors of one class can call each other through such a cell without either importing an interface: the class is the contract.

```brevity
Chatter = () -> *{
  news *List = []
  @peer *class | null = null
  @add! = (t Text) -> {
    news.append!(t)
    if (@peer) { @peer.gossip!(t) }
  }
  @gossip! = (t Text) -> { news.append!(t) }
}
```

## `self`

`self` is the actor itself, as a value. A writing function that falls off its end returns it, and so does `return self`. Seen from outside, a self-return is the actor's address, typed by its class (see [Functions](../functions/index.md#effects-in-detail)).

## Test Files

- [`peer.test.js`](peer.test.js): `class` — peer-shaped @-cell, two-actor gossip ring
- [`peer_list.test.js`](peer_list.test.js): *List[class] — peers iterate a shared list-actor of their own kind
- [`self.test.js`](self.test.js): `class` — recursive list reverse
- [`self_class.test.js`](self_class.test.js): class as a value — compilation
- [`class_inherited.test.js`](class_inherited.test.js): `class(…)` in an inherited function builds self's class
- [`self_return.test.js`](self_return.test.js): a self-return, seen from outside
