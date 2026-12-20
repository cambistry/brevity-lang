# Brevity in one sitting

This is a walk through the language, from a single file to a program of many actors. It covers the ideas and the everyday forms. The exact rules live beside the tests that pin them down, and each section ends with a pointer to them.

If you haven't yet, read the [README](./README.md) first. For the model underneath, see [Plover](./docs/PLOVER.md) and [Values and actors](./docs/VALUES_AND_ACTORS.md).

## A file is an actor

Here is a complete Brevity program:

```brevity
@ping = () -> status: "ok"
```

The file is an actor, built once when it loads. `@ping` is a message it accepts. Send it `ping` and it replies `status: "ok"`. There is no `main`, no server setup and no export list: a file's `@` names are its public surface, and everything else is private.

Functions come in three kinds of visibility:

```brevity
@quad = (n Integer) -> #twice(#twice(n)) \ public: a message others can send
#twice = (n Integer) -> n * 2            \ private to this actor
```

A name without a mark is local to where it's written. A `#` name is the actor's own. An `@` name is the actor's public face. That's all "private" and "public" mean: whether another actor can send it.

*Fine print:* [Functions](__tests__/functions/index.md), [Syntax](__tests__/syntax/index.md).

## Arguments and replies are the same shape

A parameter list can be positional, named or both, and so can a reply:

```brevity
@add = (a Integer, b Integer) -> sum: a + b
@area = (width: Integer, height: Integer) -> width * height
@measure = (n Integer) -> (n, doubled: n * 2, label: "done")
```

`@measure` replies with three things at once, one positional and two named. A caller takes them apart in one line:

```brevity
#measure = (n Integer) -> (n, doubled: n * 2)

@pipe = () -> {
  v Integer, :doubled Integer = #measure(5)
  return :v, :doubled
}
```

That bundle, positionals then names in parentheses, is a *tuple*. It isn't an object and it has no class; it's just the shape of what's being passed. On the wire, a request's arguments and a reply's values are the same kind of JSON, so whatever a function can accept it can also return.

*Fine print:* [Tuples](__tests__/types/index.md), [Destructuring](__tests__/destructure/index.md), [Returns](__tests__/functions/returns.md).

## State lives in cells

An actor's state is a set of *cells*. A `*` before a type marks one:

```brevity
count *Integer = 0

@inc! = () -> { count <- count + 1 }
@total = () -> count
```

`count` holds an `Integer` that can change. `<-` writes a new value into the cell. A cell is the actor's own: no other actor can reach into it. They have to ask, by sending a message.

## Effects are in the name

Look at `@inc!`. The `!` is part of its name, and it isn't decoration: a function that writes a cell must say so. Drop the `!` and the file doesn't compile:

```text
'@inc' writes (count <- …), so it must be named '@inc!' or '@inc.'
```

The rule follows calls. A function that calls another actor's `!` function writes too, and needs the mark as well. So the names in a program are an honest map of where its effects are: a function with no mark only reads.

A `.` marks the other kind of effect: a function that writes and sends no reply. Its caller doesn't wait, and the call ends in `...`:

```brevity
use Log = "./log"

@note. = (message: Text) -> { Log.write(:message)... }
```

`Log`'s `write.` is silent, so `@note.` writes and is silent too.

In docs and types the arrow says the same thing: `->` reads, `=>` writes, `=> .` writes and stays silent.

A `!` function with nothing to return returns the actor itself, so calls chain: `laps.inc!.inc!.total` (from the next section's `laps`).

*Fine print:* [Effects in detail](__tests__/functions/index.md), [Waiting for a write](__tests__/operators/index.md).

## Actors that build actors

A file is one actor. Most programs need many: one per account, per player, per open document. An actor with a `new` builds them:

```brevity
Counter = (@name: Text, start: Integer = 0) -> *{
  count *Integer = start

  @inc! = () -> { count <- count + 1 }
  @total = () -> count
}

laps = Counter(name: "laps")
score = Counter(name: "score", start: 10)

@lap! = () -> { laps.inc!() }
@board = () -> (laps: laps.total(), score: score.total())
```

`Counter` is a function whose value is an actor: `*{ … }` (or `actor { … }`) makes one each time it's evaluated, and it reads the call's params. Each call to `Counter(…)` builds a new one, with its own `count`. `laps` and `score` hold their addresses. `@name` publishes a constructor parameter, so other actors can read it.

There's no `class` keyword. `Counter` is an actor too, and the actors it builds are of class `Counter`: classes are a relationship between actors, not a separate kind of thing.

An actor can extend another with `^`, building its parent's part with `super`:

```brevity
Counter = (start Integer = 0) -> *{
  count *Integer = start
  @total = () -> count
}

Lap = Counter ^ (track: Text, start Integer = 0) -> *{
  super(start)
  @track = () -> track
}
```

*Fine print:* [Actors with a `new`](__tests__/classes/index.md), including [subclasses in detail](__tests__/classes/index.md).

## Values are just data

Not everything should be an actor. A point, a date or a line item has no identity of its own: two equal ones are the same thing. Those are *values*, and a `term` declares their shape:

```brevity
term Point(x: Integer, y: Integer)

here *Point = Point(x: 0, y: 0)

@step! = (dx Integer) -> { here <- Point(x: here.x + dx, y: here.y) }
@where = () -> here
```

A value never changes. To move, `@step!` builds a new `Point` and writes it into the cell. Values travel by copy; actors travel by address. That one line between them settles a great deal, and [Values and actors](./docs/VALUES_AND_ACTORS.md) follows it through.

*Fine print:* [Types](__tests__/types/index.md), [Core types](__tests__/core_types/index.md).

## Dependencies are declared

An actor talks only to actors it has been given: ones it built, ones whose addresses reached it in a message, and the dependencies it declares. A `use` declares one by path. Here are two files:

```brevity
\ tally.bv
total *Integer = 0

@add! = (k Integer) -> {
  total <- total + k
  return total
}
@total = () -> total
```

```brevity
\ scoreboard.bv
use Tally = "./tally"

@score! = (points Integer) -> { Tally.add!(points) }
@current = () -> Tally.total()
```

`Tally.add!(points)` is a message. The compiler checks it against the service document it extracts from `tally.bv`, its public surface. So `Tally.add!("ten")` doesn't compile:

```text
'Tally.add!()' arguments don't match any signature: (Integer). positional arg 1: expected Integer, got Text
```

The effect check crosses the boundary too: `Tally.add!` writes, so `@score` must be `@score!`.

Whether the other actor runs in the same process, in the browser or on another machine doesn't change the code. A file can publish builders, too: an `@` on an actor with a `new` puts it in the file's service document, and another file takes it by name:

```brevity
\ counters.bv
@Counter = (@name: Text, start: Integer = 0) -> *{
  count *Integer = start
  @inc! = () -> { count <- count + 1 }
  @total = () -> count
}
```

```brevity
\ race.bv
use :Counter = "./counters"

laps = Counter(name: "laps")

@lap! = () -> { laps.inc!() }
```

Because every dependency is declared, a file's `use` lines are a complete list of who it can reach from the start. In a test, the test answers for them.

*Fine print:* [`use`](__tests__/syntax/index.md), [Services](__tests__/services/index.md), [Remote actors](__tests__/cam/remote_instance.md).

## Anything can be watched

Any function that reads can be subscribed to. The subscriber gets the current answer, then a new one whenever a cell the function read changes:

```brevity
body *Integer = 0
@doubled = { body * 2 }

seen *Integer = 0
@watch. = { sub @doubled, (v) -> { seen <- v } }
```

There's no separate event system. A subscription is an ordinary request whose reply keeps coming, so a value on a web page, a cache and a dashboard on another machine all stay current the same way. In a template, `{{ … }}` subscribes to whatever it reads; the [README](./README.md) has a page built that way.

*Fine print:* [Function subscriptions](__tests__/functions/subscribe.md), [Keywords](__tests__/keywords/index.md), [XML](__tests__/xml/index.md), [HTML](__tests__/html/index.md).

## Lists, loops and control

Lists are values. `over` maps one, `reduce` folds one, and a trailing block is the function:

```brevity
@squares = (nums List[Integer]) -> over(nums) (n Integer) -> n * n
@sum = (nums List[Integer]) -> reduce(0, nums) (acc Integer, n Integer) -> acc + n
```

There are no general-purpose `for` loops. Beyond `over` and `reduce` there are `if`, `repeat while` and `repeat until`, and `catch` for leaving early.

*Fine print:* [Keywords](__tests__/keywords/index.md), [Conditions](__tests__/keywords/index.md), [List methods](__tests__/core_types/list_methods.md).

## Dense or spacious

Every body can be written two ways: on a line, or as a block that reads top to bottom. A block runs to the end of the file, which is the usual case, or to `end` and its name when something follows it.

```brevity
@add = (a: Integer, b: Integer) -> sum: a + b

@addLong = (
  a: Integer
  b: Integer
) -->
  sum Integer = a + b
  return :sum
end @addLong

@report = () -->
  total Integer = 40 + 2
  return :total
```

`@addLong` closes with `end` because `@report` follows it; `@report` runs to the end of the file. They all mean what they'd mean on one line. Use whichever reads better.

## Where to go next

- [Syntax crib](./docs/SYNTAX_CRIB.md): every current form, compactly.
- [Feature notes](./LANGUAGE_FEATURES.md): one page per area, each beside its tests.
- [Plover](./docs/PLOVER.md): the messages underneath all of this.
- [Usage](./USAGE.md): compiling and running, from JavaScript.
- [Writing Brevity with an LLM](./docs/LLM_WRITING_BREVITY.md).
