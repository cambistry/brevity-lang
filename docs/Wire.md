# Wire: Wire Is Routed Envelopes

Wire is a protocol for actors. Each message is an envelope: an address on the outside and a typed tuple inside. Every actor, whatever it's written in and wherever it runs, receives envelopes and sends others.

Wire is a protocol of values, not of JSON. It travels well over JSON, or any plainly structured data format, and this page writes it as JSON.

Brevity is a language for speaking Wire. This page is about the protocol: what an envelope holds, and how a handful of shapes cover calls, construction, subscriptions, state and tests.

## Why a protocol first

Most programs are mostly boundaries. A request arrives; the program reads some state, asks another service, reshapes the answer, replies, starts something new, or keeps someone informed as a value changes. Languages usually give each of those its own mechanism: method calls here, an HTTP client there, an event emitter, a persistence layer, a mocking library.

Wire gives them one. Each is an envelope from one actor to another. The same shape covers:

- calling a function in the same actor, or in another
- calling a service in another process or on another machine
- building a new actor
- driving the browser
- talking to JavaScript, Rust and Erlang
- subscribing to a value that changes
- capturing and restoring an actor's state
- testing, by sending envelopes and reading replies

## The envelope and its contents

An envelope has two parts.

**The outside** routes it and labels what's in it:

- `id` pairs a reply with its request.
- `fr` is who sent it; `to` is where it's going. Each is an address.
- `ty` attests the types of the contents. Contents with values and no `ty` are refused.

**The inside** is one of three things, each a tuple:

- `op`, an operation and its arguments: a request.
- `re`, a reply.
- `ex`, an operation's failure, under the operation's name.

Nothing else is carried. A request and a reply are the same envelope, its contents going the other way.

## A request and its reply

A request names its operation in `op`. If the operation replies, the reply comes back as `re`, under the same `id`:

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

An operation with no arguments is just its name, and its reply can still have structure:

```json
{ "id": "1", "op": "ping", "fr": "Tester" }
```

```json
{ "id": "1", "re": { "status": "ok" }, "to": "Tester", "ty": { "status": "Text" } }
```

In Brevity the receiving side of that exchange is one line: `@ping = () -> status: "ok"`.

An operation that fails replies `ex` instead, under the operation's name:

```json
{ "id": "1", "ex": { "make": "error" }, "to": "Tester" }
```

## Contents are tuples

Arguments and replies are both tuples: positional values, then named ones. Each collapses to the simplest JSON that says what it holds.

- One positional value is that value: `op: { "inc": 3 }`, `re: 3`.
- Named values alone are their map: `op: { "put": { "k": 1 } }`, `re: { "result": 10 }`.
- Otherwise a list, the named values in a final map: `op: { "add": [7, { "k": 8 }] }`, `re: [1, 2, { "x": 3 }]`.
- Nothing at all is an empty list: `re: []`.

A tuple that would collapse, sent in brackets, is malformed, as is an `op` that is a list.

`ty` has the same shape as what it labels: one tag for one value, a map of tags for named values alone, a list of tags otherwise:

```json
{ "id": "7", "re": [3, { "k": "a" }], "to": "c", "ty": ["Integer", { "k": "Text" }] }
```

A List's tag is its elements' types by position, `["%t", "List", ["Integer", "Text"]]`. Its elements are a tuple too, so a List of one is that element: `re: 5` with `["%t", "List", "Integer"]`.

The tuple is not a type. Each slot is typed, and `ty` lists the slots' types. Nothing describes the tuple as a whole.

## Addresses

An address is a path of names joined by colons: `main:Box:1` is the first `Box` made in `main`. One that starts with a colon is relative to the actor reading it: `:x` is its own `x`, and `:` alone is the actor itself. Nothing in an address is escaped.

`fr` and `to` always hold an address, so the key says what it is. Anywhere else, a string is an address when its tag in `ty` says so: `"WebView:1"` tagged `WebView` is an actor, and the same string tagged `Text` is text.

The runtimes today still wrap an address value in a marker; it is on its way out, and these docs write addresses bare.

An address is a value like any other. It can be passed in an envelope, stored in a cell or returned. Passing one on is how one actor introduces another.

## Building an actor is an envelope

To build an actor, send `$new` to the actor whose `new` it is. The reply is the new actor's address:

```json
{ "id": "1", "op": { "$new": { "path": "/main" } }, "to": "WebView", "ty": { "path": "Text" } }
```

```json
{ "id": "1", "re": "WebView:1", "ty": "WebView", "fr": "WebView" }
```

From then on, envelopes go to that address:

```json
{ "id": "2", "op": "open", "to": "WebView:1" }
```

## Watching is an envelope

A subscription is a request whose reply keeps coming. The subscriber sends `$sub`, here to a cell named by the last part of `to`:

```json
{ "id": "9", "op": "$sub", "to": ":val", "fr": "Subscriber" }
```

The first reply carries the current value; each change sends another, under the same `id`:

```json
{ "id": "9", "re": 0, "to": "Subscriber", "ty": "Integer" }
```

```json
{ "id": "9", "re": 7, "to": "Subscriber", "ty": "Integer" }
```

A function is subscribed to the same way, and replies again whenever a cell it read changes.

There is no second protocol for events. A live value on a web page, a cache and a dashboard on another machine all use this one exchange.

## State is an envelope

An actor's state can be asked for and put back. `capture` replies with a snapshot of its cells:

```json
{ "id": "1", "cam": "capture", "fr": "parent" }
```

```json
{ "id": "1", "re": { "~count": 42 }, "to": "parent" }
```

`hydrate` pours a snapshot into an actor, which carries on from there:

```json
{ "id": "2", "cam": [{ "~count": 5 }, "hydrate"], "fr": "parent" }
```

Capture one actor and hydrate two new ones, and you have two independent copies that go their own ways from the same moment. See [Marshal / Lifecycle](../__tests__/marshal/index.md).

## Testing is an envelope

A test doesn't reach inside an actor. It sends envelopes and checks the replies: the same JSON anything else would send. A few test-only envelopes read and set state directly:

```json
{ "id": "1", "test": { "get": "~count" }, "fr": "t" }
```

They pass the same checks as any other: arguments still need their `ty`. See [Wire test messages](../__tests__/cam_test/index.md).

## Every runtime boundary is an actor boundary

Wire doesn't require actors to share an implementation language. A JavaScript actor, an Erlang actor, a Rust actor, an actor in the browser and a native service can all take part, as long as each speaks Wire.

- A program defines what its actors do and the shapes of their envelopes.
- A host routes envelopes by their addresses.
- Foreign code joins by behaving like an actor.

So Wire is also a foreign-function interface. Calling into another language isn't an escape from the model; it's one more actor boundary. See [Wire / Interop](../__tests__/cam/index.md).

## What Wire doesn't claim

Wire is a message protocol, not a distributed system. Discovery, connection, durable routing, deployment, cryptography and cluster management can all live around its actors. What Wire offers is that a program talks to those things as actors, instead of threading transport details through its logic.

## In one sentence

Wire makes every boundary in a program the same boundary: an addressed envelope holding a typed tuple.

## Related reading

- [Values and actors](./VALUES_AND_ACTORS.md): what travels by copy, and what by address.
- [Brevity in one sitting](../LANGUAGE_OVERVIEW.md): a language that speaks Wire.
- [Wire / Interop](../__tests__/cam/index.md), [Remote actors](../__tests__/cam/remote_instance.md), [Function subscriptions](../__tests__/functions/subscribe.md).
