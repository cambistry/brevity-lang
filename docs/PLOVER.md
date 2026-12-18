# Plover: actors and messages

Plover is the protocol Brevity actors speak. Every message is a small piece of JSON. Every actor, whatever it's written in and wherever it runs, is something that receives those messages and sends others.

Brevity is the language for writing Plover actors. This page is about the protocol: what a message looks like, and how a handful of shapes cover calls, construction, subscriptions, state and tests.

## Why a protocol first

Most programs are mostly boundaries. A request arrives; the program reads some state, asks another service, reshapes the answer, replies, starts something new, or keeps someone informed as a value changes. Languages usually give each of those its own mechanism: method calls here, an HTTP client there, an event emitter, a persistence layer, a mocking library.

Plover gives them one. Each is a message from one actor to another, and Brevity source is a compact way to write those messages down. The same shape covers:

- calling a function in the same actor, or in another
- calling a service in another process or on another machine
- building a new actor
- driving the browser
- talking to JavaScript, Rust and Erlang
- subscribing to a value that changes
- capturing and restoring an actor's state
- testing, by sending messages and reading replies

## A message and its reply

A request names an operation in `op`. If the operation replies, the reply comes back as `re`, with the same `id`:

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

- `id` pairs a reply with its request.
- `fr` and `to` say who sent it and where it's going.
- `ty` attests the types of what's carried. An op with arguments and no `ty` is refused.

An operation with no arguments is just its name, and its reply can still have structure:

```json
{ "id": "1", "op": "ping", "fr": "Tester" }
```

```json
{ "id": "1", "re": { "status": "ok" }, "to": "Tester", "ty": { "status": "Text" } }
```

On the receiving side, that whole exchange is one line of Brevity: `@ping = () -> status: "ok"`.

### How arguments and replies are written

Arguments and replies are both tuples, positional values then named ones, and both collapse to the simplest JSON that says what they hold. An op with arguments is an object with one key, the operation's name, and the arguments as its value:

- one positional value is that value: `op: { "inc": 3 }`
- named values alone are their map: `op: { "put": { "k": 1 } }`
- otherwise a list, with named values in a final map: `op: { "add": [7, { "k": 8 }] }`

A reply follows the same rule: `re: 3`; an actor by its address, `re: "#<WebView:1>"`; `re: { "result": 10 }`; `re: [1, 2, { "x": 3 }]`; and nothing at all, `re: []`. A reply that would collapse, sent in brackets, is malformed, as is an array `op`.

`ty` collapses the same way: one tag for one value, a map of tags for named values alone, a list of tags otherwise. A List's tag is its elements' types by position, `["%t", "List", ["Integer", "Text"]]`, and its elements are a tuple too: a List of one is that element, `re: 5` with `["%t", "List", "Integer"]`.

## Building an actor is a message

To build an actor, send `$new` to the actor whose `new` it is. The reply is the new actor's address:

```json
{ "id": "1", "op": { "$new": { "path": "/main" } }, "to": "WebView" }
```

```json
{ "id": "1", "re": "#<WebView:1>", "ty": "WebView", "fr": "WebView" }
```

From then on, messages go to that address:

```json
{ "id": "2", "op": "open", "to": "WebView:1" }
```

An address is a value like any other: it can be passed in a message, stored in a cell or returned. Passing it on is how one actor introduces another.

## Watching is a message

A subscription is a request whose reply keeps coming. The subscriber sends `$sub`, here to a cell named by the last part of `to`:

```json
{ "id": "9", "op": "$sub", "to": ":val", "fr": "Subscriber" }
```

The first reply carries the current value:

```json
{ "id": "9", "re": 0, "to": "Subscriber", "ty": "Integer" }
```

Each change sends another, under the same `id`:

```json
{ "id": "9", "re": 7, "to": "Subscriber", "ty": "Integer" }
```

```json
{ "id": "9", "re": 20, "to": "Subscriber", "ty": "Integer" }
```

A function is subscribed to the same way, and answers again whenever a cell it read changes:

```json
{ "id": "1", "op": "$sub", "to": "Remote:val" }
```

There is no second protocol for events. A live value on a web page, a cache and a dashboard on another machine all use this one exchange.

## State is a message

An actor's state can be asked for, and put back. `capture` replies with a snapshot of its cells:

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

Capture one actor, hydrate two new ones, and you have two independent copies that go their own ways from the same moment. See [Marshal / Lifecycle](../__tests__/marshal/index.md).

## Testing is a message

A Brevity test doesn't reach inside an actor. It sends messages and checks replies, the same JSON anything else would send. A few test-only messages read and set state directly:

```json
{ "id": "1", "test": { "get": "~count" }, "fr": "t" }
```

They pass the same checks as any message: an op with arguments still needs its `ty`. See [Plover test messages](../__tests__/cam_test/index.md).

## Every runtime boundary is an actor boundary

Plover doesn't require actors to share an implementation language. A JavaScript actor, an Erlang actor, a Rust actor, an actor in the browser and a native service can all take part, as long as each speaks Plover.

- Brevity source defines what actors do and the shapes of their messages.
- The compiler emits code for a target runtime.
- The host routes messages.
- Foreign code joins by behaving like an actor.

So Plover is also Brevity's foreign-function interface. Calling into another language isn't an escape from the model; it's one more actor boundary. See [Plover / Interop](../__tests__/cam/index.md).

## What Plover doesn't claim

Plover is a message protocol, not a promise that this repository contains every piece of a distributed system. Discovery, connection, durable routing, deployment, cryptography and cluster management can all live around Brevity actors. What Plover offers is that a program talks to those things as actors, instead of threading transport details through its logic.

## In one sentence

Plover makes every boundary in a program the same boundary, and Brevity makes the actors on either side of it easy to write.

## Related reading

- [Values and actors](./VALUES_AND_ACTORS.md): what travels by copy, and what by address.
- [Brevity in one sitting](../LANGUAGE_OVERVIEW.md): the language that writes these messages.
- [Plover / Interop](../__tests__/cam/index.md), [Remote actors](../__tests__/cam/remote_instance.md), [Function subscriptions](../__tests__/functions/subscribe.md).
