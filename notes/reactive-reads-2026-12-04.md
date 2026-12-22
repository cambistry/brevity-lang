# Reactive reads — 2026-12-04

Decided in discussion (2026-12-03 and 04). Builds on `reactive-closures-2026-04-13.md` (a closure
is subscribed to, and replays), `sub-keyword-2026-11-26.md` (`sub`, the wire op `$sub`),
`dir-names-entries-and-path-2026-12-01.md` (an entry's address, a Dir's subscriptions) and
`cells-as-actors-ordering-2026-11-11.md` (turns are open, T2, until T3 is taken up).

Supersedes:
- "Unsubscribe deferred" in `big-factory-example-2026-04-21.md`: `$unsub` is below.
- Nothing in `subscribability-2026-11-23.md`. Its rule 1 stands: a function that reads nothing
  subscribable refuses `$sub` (see `once` below).

## The problem

A function's dependencies are the cells it captures, known when it is compiled. A read through
an address made in the body is not among them:

```brevity
@rows = { map slugs, (slug) -> tickets["#{slug}.md"].title }
```

`slugs` is captured. Each `tickets[…].title` is an address that exists only once the body has
run, so nothing tells `@rows` when that file changes.

The case behind it: the board reads every ticket file at launch to show the forty on screen. It
should read, and watch, only those.

## The rule

**While a function's body is evaluated to answer a `$sub`, each read it makes goes out as a
`$sub`.** The first reply is the value the body uses, as a read's reply would be. Each later
reply under that id is the dependency publishing.

A plain call answers no `$sub`, so its reads are plain reads and nothing stays open.

As messages, with a view subscribed to a column whose window holds `a` and `b` (addresses
shortened):

```
view → Column    { op: "$sub", to: "@rows", id: "7" }
Column → file a  { op: "$sub", to: "[a.md]:title", id: "20" }
file a → Column  { id: "20", re: ["Fix x"] }
Column → file b  { op: "$sub", to: "[b.md]:title", id: "21" }
file b → Column  { id: "21", re: ["Add y"] }
Column → view    { id: "7", re: [["Fix x", "Add y"]] }
```

Later `a.md` is edited. The file has Column among its subscribers, so it publishes; Column
evaluates the body again and publishes to its own:

```
file a → Column  { id: "20", re: ["Fix x properly"] }
Column → view    { id: "7", re: [["Fix x properly", "Add y"]] }
```

The subscriber does nothing after its `$sub`. A change starts at the file and travels up through
each subscription that was made on the way down.

A captured cell is the same case with the address known sooner: `{ count * 2 }` answering a
`$sub` subscribes to `count`.

## What is live is lexical

- A read written in the function's body is live, a lambda written there included
  (`(slug) -> tickets[…].title` above).
- A call to another function is a read of it: it goes out as a `$sub` to that function, with
  the call's args, and that function's body follows the same rule.
- The compiler decides it. `tickets` is a typed address, so `tickets[k].title` is known to be a
  read through an address though `k` is not known.

## Dependencies belong to a subscription

The `$sub`s a body sends while answering a subscriber's `$sub` are that subscription's. Two
subscribers, or one with different args, have each their own.

## Both ends keep the `$sub`

Every `$sub` is kept as it was sent (its `to`, op, args and `id`) at both ends, for as long as
it is open:

- **by the subject,** which answers it: to evaluate again and publish under that id;
- **by the sender:** to tell its replies apart, and to send its `$unsub`.

Always, whatever the dependency: one the sender doesn't keep can never be ended, and its subject
publishes to it for good.

## When a dependency publishes

The body is evaluated again, and the result is published to the subscription it belongs to.

The dependencies the body reads this time are compared with those it read the last, each as the
message that asked for it: its `to`, its op and its args.

| A dependency | |
|---|---|
| read both times | kept: nothing is sent |
| read last time only | `$unsub` |
| read this time only | `$sub` |

A kept dependency's value is its latest reply, held with the subscription: the dependency sends
each change, so what is held is current.

So a scroll by one row keeps every title still in the window, drops one and adds one.

**Every evaluation publishes,** whether or not its value differs from the last. Publishing only
a changed value needs the last one kept per subscription. It is probably the language's to do,
since the publisher already keeps its subscribers and their args; it is a later decision.

## `$unsub`

```
{ op: "$unsub", to: <the $sub's to>, id: <the $sub's id> }
```

It carries the `id` and the whole `to` of the `$sub` it ends, and no args and no `ty`. The
subject sends nothing more under that id.

Nothing is replied to an `$unsub` that ends a subscription. The subscription is the one with
that `id`, that `to` and that sender: two subscriptions to one function with different args
differ by `id`. An `$unsub` that names none (another id, another `to`, another sender, or one
carrying args or a `ty`) fails as any op nothing answers does, from the `to` it named:

```
{ id: "9", ex: { "$unsub": "unhandled" }, to: <sender>, from: <the to it named> }
```

An `$unsub` to a cell a block inherits ends the subscription its base holds for it.

A function sent `$unsub` sends `$unsub` to each dependency of that subscription. So a subscriber
that leaves releases everything its subscription opened, all the way down.

## `once`: a read that isn't followed

```brevity
@rows = { map slugs, (slug) -> once(tickets["#{slug}.md"].title) }
@fn = (args) -> once { … }
```

- `once(expr)` and `once { body }`: the reads written inside go out as plain reads, whoever
  asked. A captured cell and a call are reads too: `{ total * once(rate) }` follows `total` and
  takes `rate` as it is.
- `once` is reserved.
- It is lexical, as liveness is. A closure written inside is its own function: subscribed to,
  its reads are live unless it has a `once` of its own.
- (2026-12-06) A function whose body is `once { … }` makes no live read, and can't be subscribed
  to: a `$sub` or `$sub.` to it is unhandled. So is one to a function that reads nothing
  subscribable (`subscribability-2026-11-23.md`, rule 1), once that can be decided.
- (2026-12-05) `once { … }` stands only as a function's body, after `->`: `once` elsewhere takes
  parens. `once(expr)` is the expression itself, marked, so every pass reads it as written; a
  statement whose value it is runs outside the subscription being answered, and so does a
  `-> once` function's whole body, the subscription put back after (an early return included).

A bind inside the body is no escape: its right side is a read written in the body. And a read
can't be moved out of the body when its address is made there.

Considered and not taken:
- `#( … )` and `#{ … }`. `#{ }` is the snapshot form in strings and element content
  (`scoped-styles-2026-11-09.md`), and both lex cleanly, but before a paren `#` reads as a
  private name (`#f(x)` beside `#(f(x))`), and `#{ }` reads as interpolation.
- `x.title.once`: not a member of anything, and it would take the name on every actor.
- `as` to a value type: `{ count as Text }` in a live hole must stay live.

## Why live is the default

- **The opt-in is the subscriber's.** `x = col.rows` reads once. `sub col.rows, …` and a
  `{{ }}` hole ask to be kept current. Inside what they asked for, a read that isn't followed
  is a hole in the answer.
- **The two mistakes differ.** A `once` left out costs an update nobody needed. A marker left
  off a dependency, were following the marked case, gives its subscribers a stale value and
  says nothing.
- **One function serves both callers.** The board's print calls `@rows`; its view subscribes to
  it. The caller decides, not the function.
- **A cell is already read this way.** Nobody marks `count` in `{ count * 2 }`.

The cost is that a line can open many subscriptions without showing it. It is bounded by what
the subscriber asked for and released when it leaves.

## A file of a type answers the type's views

`Dir[TicketFile]`'s entry is a TicketFile with a file behind it. It answers TicketFile's views
as ops: `title`, `body`, and `$sub` on each. So `tickets[k].title` is one message to the entry,
and a subscription to it is a subscription to the title.

## Ordering

Turns are open (T2 in `cells-as-actors-ordering-2026-11-11.md`): while a body waits on a reply,
any other message is handled. A body waits on each `$sub`'s first reply, so a dependency can
publish, or the subscriber leave, while it is being evaluated. The rule doesn't lean on the
turn. Per subscription:

- **One evaluation at a time.** A dependency that publishes during one starts no second: it is
  noted, and when the evaluation ends the body is evaluated once more.
- **Dependencies are compared when an evaluation ends,** against those held then.
- **An `$unsub` during one ends it:** its result isn't published, and every dependency it holds
  or has just opened is sent `$unsub`.

T3, when it is taken up, holds a dependency's publish until the turn ends, and the first of
these follows from it.

## The case, written

```brevity
tickets = Dir[TicketFile]("../../../.kanban/tickets/*.md")

Column = (lines *Text) -> *{
  @offset *Integer, @height *Integer = 0, 0
  slugs = { Text.split(lines, "\n") |> List.from(@offset) |> List.take(@height) }
  @rows = { map slugs, (slug) -> tickets["#{slug}.md"].title }
}
```

The view makes a Column per list file, writes `offset` and `height`, and subscribes to `rows`.
Only the tickets in the window are read, and a ticket that leaves it is no longer watched.

The constructor's header and the two cells declared on one line are sketches, each a question of
its own.

## Not here

- `Stream[Text]`: a file read only as far as its title. `Text` and `Blob` functions would take
  overloads for it and give a stream where the receiver wants one. Left out of this pass.
- `$sub` that replies at once against `$sub.` that waits for the first change. A read sent as a
  `$sub` relies on the reply at once.
- A derived cell, `x &T = { … }`, and where the `&` sigil stands.
- When a file's actor is let go once nothing watches it.

## Open

- **A function that cannot change.** One that reads nothing subscribable refuses `$sub`, as a
  `-> once` function does; deciding it needs the compiler to find such functions through their
  calls. Later.
- **Where a typed file's views run.** plover's File holds text; a view is compiled into the
  program that names the type.
- **A subscription a program ends itself.** `$unsub` is sent by the runtime here. Whether `sub`
  gives something to end it with is not decided.
