# Values and actors

Everything a Brevity program handles is one of two kinds of thing.

A **value** is content: `5`, `"hello"`, `[1, 2, 3]`, `Point(1, 2)`. It never changes and has no address. Two equal values are interchangeable; there's no asking which `5` you mean.

An **actor** is an identity: a counter, an account, a page, a service. It has an address and a mailbox, and it may hold state that changes. Two accounts with the same balance are still two accounts.

Most of what other languages decide case by case — what is copied and what is shared, what can change, what has an address, what can be watched, what a message can carry — Brevity settles by which side of that line a thing is on.

## Side by side

|  | value | actor |
|---|---|---|
| Is | content | identity |
| Made by | a type | an actor's `new` (or declared) |
| Passed | by copy | by address |
| Changes | never | through its cells |
| Address and mailbox | no | yes |
| On the wire | inline, as JSON | as an address, `main:Box:1` |
| Examples | `5`, `"hello"`, `Point(1, 2)`, `[1, 2, 3]` | `Counter(0)`, `*Point(1, 2)`, `*Integer(0)` |

## Two ways to construct

A **type** makes values. `term` declares one:

```brevity
term Point(Integer, Integer)

p = Point(1, 2)
```

`p` is a value: a shaped piece of data that can be read, passed and copied, but never changed.

An **actor with a `new`** makes actors:

```brevity
Counter = (start Integer) -> *{
  count *Integer = start

  @inc! = () -> { count <- count + 1 }
  @get = () -> count
}

c = Counter(0)
```

`c` holds an actor's address. The actor has its own `count`, a mailbox for messages, and a public face of two functions. `Counter` is a function answering `*{ … }`, an actor literal: each call makes a new actor, and the literal reads the call's params. Bound to a name on its own, `S = *{ … }` is one actor, a singleton, and isn't called.

`Counter` is an actor too, and the actors it builds are of class `Counter`. A class is that relationship between an actor and its maker, not a separate kind of thing, and there's no `class` keyword to declare one. Like any actor, `Counter` can be held as a value: `k = Counter` holds its address, typed `Actor`. On the wire an actor that a `new` built is tagged with its maker, `:Counter`. One that no `new` built — `Counter` itself, a singleton, the file — is tagged `*`.

## `*` turns a value into an actor

Wherever a value could go, a `*` in front asks for an actor of the same shape:

```brevity
term Point(Integer, Integer)

count *Integer = 0           \ a cell: an Integer that can change
p = Point(1, 2)              \ a value
a = *Point(1, 2)             \ an actor shaped like a Point
```

In a parameter, `*` asks for a cell, which grants the right to write it:

```brevity
count *Integer = 0

inc! = (target *Integer) -> { target <- target + 1 }

@bump! = () -> { inc!(*count) }
```

At the call, `*count` passes the cell itself rather than its current number. Same shape, different kind of thing: that's the whole rule for `*`.

## Change lives in actors

A value can't be changed. There's no way to alter `5`, or `Point(1, 2)`, or a list. Giving a name a new value isn't changing the old one.

Change happens in cells, and cells belong to actors. `<-` writes a new value into a cell; the cell stays the same cell, and only its content is new. An actor's state is just the set of its cells.

So shared, changing state has exactly one place to live: inside an actor, where every change goes through that actor's own functions.

## Copies and addresses

Inside one actor, values and addresses are both just names. Between actors the difference matters:

- A value is **copied**. The receiver gets its own, and nothing it does can affect the sender's.
- An actor is **passed by address**. The receiver can now send messages to the same actor the sender holds.

The wire shows it directly. Values appear inline in `op`, `re` and `ty`; actors appear as addresses, like `./thing:9` or `:Box:1`. That's why `Point` and `*Point` aren't two spellings of one thing: they share differently and travel differently.

## Questions the line answers

- *Can it go over the wire?* A value, by copy. An actor, by address.
- *Can it change?* A value, never. An actor, through its cells.
- *Does it have a mailbox?* A value, no. An actor, yes.
- *Can I watch it?* A value, not on its own. An actor, yes: subscribe.
- *Does identity matter?* A value is its content. An actor is its address.
- *Can I save and restore it?* A value is already data. An actor, through capture and hydrate ([Marshal / Lifecycle](../__tests__/marshal/index.md)).

The same line is what lets Brevity use one model locally and remotely. A call to `Store.get(…)` is a message to an actor wherever `Store` runs, and a `Point(1, 2)` is a value wherever it appears.

## Words we use

- **Actor**, not "instance" or "object". Everything a `new` builds is an actor.
- **Class** names only the relationship between an actor and the `new` that built it. There's no `Class` type.
- **Construct**, not "instantiate". A type constructs a value; an actor's `new` constructs an actor.
- **Tuple** names a form, not a type: positionals then named fields in parens, typed by its shape. It's a value, and a name holds one only by its spread, `...t = …`.

## Related reading

- [Wire](./Wire.md): the messages actors exchange.
- [Brevity in one sitting](../LANGUAGE_OVERVIEW.md): the language walkthrough.
- [Syntax crib](./SYNTAX_CRIB.md): current forms at a glance.
- [Values](../__tests__/values/index.md), [Types](../__tests__/types/index.md), [Actors with a `new`](../__tests__/classes/index.md): the fine print.
