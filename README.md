# Brevity

**A language for programs that talk.**

Brevity is a general-purpose programming language with one firm opinion: a
program is a society of **actors**. Each actor keeps its own state, and actors
work together only by sending one another messages. Every message is plain
JSON, in a protocol called **Plover**.

That opinion isn't a framework you adopt or a library you import. It is the
grammar.

## Architecture in the punctuation

In most languages, the important facts about a function live in comments and
conventions: who may call it, whether it changes anything, whether anyone
waits for its answer. In Brevity they are part of the name, and the compiler
holds you to them.

| You write | It means |
| --- | --- |
| `@balance` | public: other actors can send this message |
| `deposit!` | changes state |
| `notify.` | changes state and sends no reply; nobody waits for it |
| `balance *Integer` | a cell: state that can change, owned by one actor |
| `use Store = "…"` | a dependency: an actor this one may talk to |

A function that changes state without a `!` doesn't compile. Neither does one
that asks another actor to change, through that actor's `!` function, without
being marked itself. Read a program's names and you know where its effects are.

## A small bank

```brevity
Account = *(@owner: Text, opening: Integer = 0) -> {
  balance *Integer = opening

  @deposit! = (amount Integer) -> { balance <- balance + amount }
  @withdraw! = (amount Integer) -> { balance <- balance - amount }
  @balance = () -> balance
}

alice = Account(owner: "Alice", opening: 100)
bob = Account(owner: "Bob")

@pay! = (amount Integer) -> {
  alice.withdraw!(amount)
  bob.deposit!(amount)
}

@balances = () -> (alice: alice.balance(), bob: bob.balance())
```

`Account` describes a kind of actor, and each `Account(…)` builds a new one.
Alice and Bob are separate actors, each with a `balance` that only its own
account can change. Everyone else has to ask, by calling a public function.

The file is an actor too, and `@pay!` and `@balances` are its public
functions. `@pay!` needs its `!`: it changes two accounts. Leave the `!` off
and the compiler refuses, with `'@pay' writes (bob.deposit!(…)), so it must be
named '@pay!' or '@pay.'`.

From the outside, each call is a JSON message and its reply (abridged):

```
→ { "id": "1", "op": { "pay!": 30 }, "ty": "Integer" }
→ { "id": "2", "op": "balances" }
← { "id": "2", "re": { "alice": 70, "bob": 30 } }
```

So anything that can send JSON can use the bank: a web page, a test, another
service, a program written in another language. No client library and no glue
code. Inside the file, `alice.withdraw!(amount)` is the same kind of message,
sent from one actor to another.

## A page that keeps itself current

```brevity
use document
use :div, :p, :button = HTML

clicks *Integer = 0

panel = <div>
  <p>Clicked {{ clicks }} times</p>
  <button onclick={ clicks <- clicks + 1 }>Click me</button>
</div>

body = document.body()
body.append!(panel)
```

The page is an actor (`document`), and so is every element on it. Writing
`<div>` asks the `HTML` actor for a new one, the way `Account(…)` asked for an
account.

Double braces make a value live. `{{ clicks }}` subscribes to the `clicks`
cell, so each click changes the cell and that one piece of text updates.
Nothing else is redrawn, and nothing sits in between: no virtual DOM and no
state library, just actors sending messages.

## What falls out of the model

- **Tests are conversations.** A test sends an actor messages and checks its
  replies, the same JSON it would exchange with anything else.
- **State you can hold in your hand.** An actor's state can be captured as a
  JSON snapshot and poured into a new actor, which carries on from there. A
  snapshot is a backup, a clone, or a starting point.
- **Values stay values.** Numbers, text, lists and records are plain data:
  copied, never changed in place. Anything with identity and changing state is
  an actor, reached only by its address. Shared mutable memory has nowhere to
  hide.
- **One program, many runtimes.** The same source compiles to JavaScript,
  Erlang, Rust and the browser, and the tests run against each.

## Status

Brevity is young and moving quickly. The compiler, the runtimes and the tests
move together, and the tests are the specification: where a note and a test
disagree, the test wins.

## Learn more

- [Plover](./docs/PLOVER.md): the actor model and the protocol.
- [Language overview](./LANGUAGE_OVERVIEW.md): the language in one sitting.
- [Values and actors](./docs/VALUES_AND_ACTORS.md): the two kinds of thing.
- [Syntax crib](./docs/SYNTAX_CRIB.md): current forms at a glance.
- [Feature notes](./LANGUAGE_FEATURES.md), each beside the tests that back it.
- [Usage](./USAGE.md): the host API, compile targets and wire format.
- [Writing Brevity with an LLM](./docs/LLM_WRITING_BREVITY.md).
- [Documentation index](./docs/README.md) and [design notes](./docs/NOTES.md).

## Try it

```bash
npm install
npm test
```

From JavaScript:

```js
import { extract, compile } from 'brevity-lang';

const { ast, interface: iface } = extract(source);
const output = compile(ast, { target: 'js' });
```

`extract()` parses a file and describes its public surface; `compile()`
checks it and emits code for a target runtime.
