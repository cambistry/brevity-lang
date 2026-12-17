# Plover: Actors and Messages

Brevity is a language for actors that speak Plover, a JSON message protocol.
This document introduces the actor model Brevity is built around and the Plover
messages that carry it.

In Brevity, a program is a tree of actors. Each actor has behavior, state, a public
message surface, and a context that determines which other actors it can
address. A child actor is not a "subobject" inside a parent. It is a
participant whose identity and authority are defined by where it lives in the
actor tree.

Brevity is the language layer for writing those actors.

## The Core Claim

Application systems are mostly boundary management.

They receive a message, consult state, call another service, transform a
result, send a reply, create a child, subscribe to future values, or hand work
to another runtime. Brevity treats those actions as one family of operations:
Plover messages between contextual actors.

That gives Brevity one steady model across several situations:

- local handler calls
- remote service calls
- actor construction
- browser host interaction
- JavaScript, Rust, and Erlang interop
- subscriptions as repeated replies
- testing through message injection

## Two Runtime Categories: Values and Actors

Every Brevity runtime entity is either a **value** or an **actor**.

- A **value** carries content. It is pass-by-value, immutable, has no address,
  no mailbox. Scalars (`Integer`, `Text`, `Boolean`) are values. Shaped data
  (`Point(1, 2)`, lists, dictionaries) are values.
- An **actor** carries identity. It is addressable, mailboxed, possibly
  stateful. Cross-actor communication is by reference (the address), never by
  copying the actor.

The split shows up in source as two different constructor shapes:

- **Types** construct values. `term Point(Integer, Integer)` declares a
  type; `Point(1, 2)` constructs a value.
- **Actors with a `new`** build actors. `Counter = *(start Integer) -> { ... }`
  declares the actor `Counter`; `Counter(0)` asks its `new` for one. The actors
  it builds are of its class: that relationship is all "class" means.

The prefix `*` sigil promotes a value to an actor at any position where the
distinction is meaningful: `*Integer(0)` is an Integer-shaped actor cell,
`*Point(1, 2)` is a Point-shaped actor. The same sigil marks a
constructor block (`*(params) -> { ... }`), where it marks the whole form as
producing an actor rather than a value.

This is the more accurate axis than "actors are not objects." An actor is never
copied as a value is: it's passed as its address, and the address is the value
(`k = Counter` holds the actor `Counter`). The word "object" was always doing two jobs — naming a record-shaped
datum and naming a runtime entity with methods. Brevity separates those: shaped
data is a value, message-receiving identity is an actor.

For the full vocabulary, see
[Values and Actors](./VALUES_AND_ACTORS.md).

## Actors Have Context

An actor does not live in a global namespace. It is hosted by a context.

That context can provide constructor params, dependency actors, remote service
interfaces, browser facilities, or parent-child routing. Brevity exposes that
context with `use`:

```brevity
use Store = "/services/store" as {
  get (key: Text) -> (value: Text)
}

@fetch = (key: Text) -> {
  :value Text = Store.get(:key)
  return :value
}
```

The actor can call `Store` because `Store` is part of its declared context.
That call may be local or remote, but the source-level relationship is the
same: send a typed message to an actor that the context made available.

## Public Surface Is Message Surface

In Brevity, `@` marks public handlers:

```brevity
@ping = () -> status: "ok"
```

That handler is not merely a method. It is a message the actor accepts. This is
why public API, type checking, test injection, and wire behavior are tied
together: they all describe what messages can cross the actor boundary.

Private functions share the same conceptual path. Brevity's self-send model
routes internal behavior through actor dispatch, preserving the idea that actor
behavior is addressed by messages even when the compiler can optimize local
execution.

## Plover Messages Use `op` and `re`

A normal Plover request names an operation with `op`. If the operation replies, the
reply comes back as `re` with the same `id`. An op with args is a call object, its
name the one key and its args the value: one positional value is that value, named
values alone are their map, others a list, named values in a final map
(`op: { "inc": 3 }`, `op: { "put": { "k": 1 } }`, `op: { "add": [7, { "k": 8 }] }`); an op
with no args is its name alone. A reply is a tuple too, its return values, and collapses: one positional value
is that value (`re: 3`, an actor by its address `re: "#<WebView:1>"`), named values
alone are their map (`re: { "result": 10 }`), others a list (`re: [1, 2, { "x": 3 }]`),
and nothing at all `re: []`. A reply that collapses, sent in brackets, is malformed,
as is an array `op`. `ty` reduces `[T]` to `T` at every level: one tag
alone for one value, the map of named values' tags for named values alone, a list of
tags otherwise. A List's tag is its elements' types by position,
`["%t", "List", ["Integer", "Text"]]`, and its elements are a tuple too: a List of
one is that element, `re: 5` with `["%t", "List", "Integer"]`.

```json
{
  "id": "100",
  "op": { "get": { "url": "https://example.com" } },
  "fr": "Primary",
  "ty": { "url": "Text" }
}
```

```json
{
  "id": "100",
  "re": { "response": "hello" },
  "to": "Primary",
  "ty": { "response": "Text" }
}
```

The `id` is the correlation key. `fr` and `to` describe routing. `ty`
carries Brevity's type attestation for the message payload or reply.

An operation with no payload can be just a selector:

```json
{ "id": "1", "op": "ping", "fr": "Tester" }
```

and its reply can still be structured:

```json
{ "id": "1", "re": { "status": "ok" }, "to": "Tester", "ty": { "status": "Text" } }
```

Actor construction is also a message. The construction operation is the
intrinsic `$new`, aimed by `to` at the actor whose `new` it is, and the reply supplies an address
that later messages can target:

```json
{ "id": "1", "op": { "$new": { "path": "/main" } }, "to": "WebView" }
```

```json
{ "id": "1", "re": "#<WebView:1>", "ty": "WebView", "fr": "WebView" }
```

After that, ordinary messages go to the returned actor address:

```json
{ "id": "2", "op": "open", "to": "WebView:1" }
```

## Subscriptions Are Repeated Replies

A subscription is almost a normal message exchange. The subscriber sends an
`op`; the publisher replies with `re`. The difference is that the publisher may
send more than one `re` for the same `id`.

For a value subscription, the request is the intrinsic `$sub`, with the
cell named by the last token of `to`:

```json
{ "id": "9", "op": "$sub", "to": ":val", "fr": "Subscriber" }
```

The first reply carries the current value:

```json
{ "id": "9", "re": 0, "to": "Subscriber", "ty": "Integer" }
```

Later changes replay through the same correlation:

```json
{ "id": "9", "re": 7, "to": "Subscriber", "ty": "Integer" }
```

```json
{ "id": "9", "re": 20, "to": "Subscriber", "ty": "Integer" }
```

Remote function subscriptions use the same idea with an addressed member:

```json
{ "id": "1", "op": "$sub", "to": "Remote:val" }
```

The important point is that subscription does not introduce a second protocol.
It is the same request/reply shape, with the reply channel intentionally left
open for future values.

## Runtime Boundaries Are Actor Boundaries

Brevity compiles to multiple targets because Plover does not require every actor
to share one implementation language. A JavaScript actor, a Rust actor, an Erlang
actor, a browser-hosted actor, and a native service can all participate if they
speak Plover.

That is the practical interop story:

- Brevity source defines actor behavior and typed message shapes.
- The compiler emits target-specific code.
- The host routes messages.
- Foreign code can join by behaving like an actor.

Plover is therefore also Brevity's foreign-function model. The foreign boundary is
not an escape from the language model; it is another actor boundary.

## What Plover Does Not Claim

Plover is the message protocol, not a promise that this repository already
contains every piece of distributed infrastructure.

Discovery, edge establishment, durable routing, deployment, cryptography, and
cluster management can exist around Brevity actors. The important point is that
application logic can talk to those capabilities as actors instead of embedding
transport-specific machinery throughout the source.

## Brevity In One Sentence

Brevity makes Plover actors writable: a compact language for defining contextual actors
whose public behavior, dependencies, state, and cross-runtime interactions are
all expressed as message-shaped code.
