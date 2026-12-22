# Plover: a call is a one-key object; `$tap` runs a message for its effect — 2026-12-15

Proposed with the user (ticket `revise-op-structure`); the direction agreed, the tap's source
spelling tentatively decided (`Box()(.rotate(45))`), the rest not decided in full; not
implemented. If taken, it supersedes:
- in `plover-op-args-bracketed-re-collapsed-2026-12-11.md`, "the element before a name is its arg
  tuple, always an array" (the one place a one-slot tuple keeps its brackets);
- in `plover-op-chains-2026-11-15.md`, the reverse Polish form (`[args] op` steps);
- in `plover-subops-2026-11-15.md`, the subop as a multi-key object in `op` (`{ op, to, ty }`).

The chain's semantics stand (each step's subject the previous step's result, one transaction, one
service), and so do the subop's (its subject its `to`, its result discarded, an `id` routing its
reply to the requester).

## The problem

`f(5)` travels as `op: [[5], "f"]`. The bracket marks an arg tuple apart from a step name, but a
one-slot tuple is its value everywhere else (`plover-one-slot-inside-2026-12-10.md`), and `(5)` has
no Brevity spelling.

## The wire form

Mark the call, not the value. Each `op` element is told by its JSON type:

- **A string** is a step with no args: `"total"`, `"$new"`.
- **An object** is exactly one step with args: its one key the method's name, its value the args,
  collapsed as values are (one positional its value, several a list, names an object).
- **An array** is a chain of steps.

```
f()                        op: "f"
f(5)                       op: { f: 5 }
f(1, 2)                    op: { f: [1, 2] }
f(k: 1)                    op: { f: { k: 1 } }
Box().add!(1).total        op: ["$new", { "add!": 1 }, "total"]
```

The source chain and the wire chain are the same sequence: each `.step(args)` is
`{ "step": args }`, a bare `.step` is `"step"`.

- **No object in `op` has two keys,** so nothing is inferred from which fields stand beside which.
- **`ty`** is as for chains: one entry per step with args, each reduced.
- **`f([1, 2])` and `f(1, 2)` are both `{ f: [1, 2] }`,** told apart by `ty` as a reply's are: a
  List's tag (`["%t", "List", …]`) against a tuple's. Under `plover-untagged-scalars-2026-12-09.md` a
  tuple of scalars travels untagged, which stays decidable only because a List always keeps its tag.
- **A regex arg** travels as its value with its type: `{ "delete!": "x" }`, `ty: "Regex"`
  (`Regex`, the user's decision of 2026-12-13).
- **Reserved methods lead with `$`** (`$new`, `$set`, `$tap`): a Brevity function name can't, so
  they never collide with an actor's own. They're methods, not message keys; an actor that doesn't
  support one refuses it as any unknown method.

## `$tap`

A step whose result is discarded, the subject kept. `$tap`'s one arg is a message: its `op` the
steps, its `to` the target relative to the subject (the subject itself when absent), an `id` routing
its reply to the requester, its own `ty`. Inside the arg, `op` and `to` are a message's keys, not
method names: a message is what `$tap` takes.

```
["$new", { $tap: { op: { "delete!": "x" } } }, { "add!": 1 }]
["$new", { $tap: { op: { $set: 100 }, to: "&:val" } }]
["$new", { $tap: { op: [{ "rename!": "x" }, "close!"], to: "&:kid" } }, { "add!": 1 }]
["$new", { $tap: { op: "count", to: "&:c", id: "7" } }]
```

- **It is the subop,** renamed for what every subop does: run, then return to the subject.
- **Only `$tap` takes a message,** since only it changes the target or routes a reply of its own.
  A same-target step is a call object, never a message.
- **No shorthand** `{ $tap: "pop!" }`: an op is itself an object (`{ $set: 100 }`), so the arg's
  being a message is what keeps it unambiguous.
- **A chain continues through whatever a step returns** (the user, 2026-12-17; `self` is the
  common case, not a rule): a value or an address, the next step its method, so
  `["val", { "$as": "Text" }]` coerces `val`'s reply. To act on the subject again after a step,
  tap the step.

A flat target shift (`["$new", { $target: "&:child" }, { $set: 100 }]`) was weighed and set aside:
it has no end, so a reader tracks the current target through the chain, and a scope end
(`$pop`, a stack) would be needed. The nesting marks the scope.

## The source form

Chains come from the source (`class-of-and-self-return-2026-11-23.md`): the compiler never merges
separate calls into one chain, since a chain is one transaction and two statements are two. So a
tap needs a form of its own that translates one to one, never an optimisation of a closure (a
closure's body may read, branch or bind, and atomicity would turn on whether a merge fired).

**A tap is `(.step)` after a call's parens: the step's result is discarded** (tentatively decided
by the user, 2026-12-15). The step is a dot chain on the subject, its leading dot "the
subject's"; everything else in it is an ordinary expression of the enclosing scope, evaluated
before the message is sent.

```brevity
b = Box()(.rotate(45))                 \ rotate on the Box; b is the Box
b = Box()(.delete!(/x/)).add!(1)       \ delete!'s match dropped; add! runs on the Box
kid = "kidname"
b = Box()(.kid.rename!(kid))           \ the Box's kid renamed to the local's "kidname"
b = Box()(.val <- 100)                 \ a write to the Box's val
b.update!(size: 10)(.color!("red")).fadeout!
```

- **Untapping is taking the parens away:** `b.update!(size: 10)(.color!("red")).fadeout!` becomes
  `b.update!(size: 10).color!("red").fadeout!`, the chain left intact. This is the user's reason
  for it over `Box().(.color!(…))`, which leaves `..color!`.
- **The leading dot** keeps the step visibly the subject's: `(kid.rename!(kid))` would read as
  acting on the scope's `kid`.
- **Inside, only a chain:** names, calls, a write at its end. Args are any expression.
- **It parses free:** `main` gives a leading dot no meaning (`v = .kid`, `f(.kid)`, `.5` and
  `B()(.kid)` are parse errors).
- **The usual case needs no tap:** a `!` method returns `self` by default, so
  `Box().delete!(/x/).add!(1)` chains when `delete!` does.
- **It rhymes with the silent dot, and differs:** `f.` and a call ending `...` send no reply at
  all; a tapped step is still in the chain, and its failure rolls the chain back.
- **The one overlap** is a call whose reply is a function: `mk()(.x)` would be a call of that
  function or a tap. The callee's type tells them (a function, an actor), which the typed tree
  always has; no other leading-dot form stands there (the case of a slot's type is `::Case`,
  `notes/enums-2026-12-15.md`).

A group of taps, each line leading with a dot:

```brevity
b = Box()(
  .kid.rename!(kid)
  .val <- 100
).add!(1)
```

### Spellings weighed

| | `Box()(.kid.rename!(kid))` (tentative) | `Box().(.kid.rename!(kid))` | `Box() { .kid.rename!(kid) }` |
|---|---|---|---|
| Parses unambiguously | yes, but for a function's reply (by its type) | yes | no: a block after a call is a trailing function (`List.map(ks) { 1 }` parses) |
| Untapped by taking the brackets away | yes | no (`..kid`) | no |
| The leading name visibly the subject's | yes | yes | yes |
| Several taps | reads a little like currying | a chain of steps | a natural group (VB's `With`, Kotlin's `apply`) |

### Short lambdas, weighed

A leading dot is a tap after a call and nothing else; the case of a slot's type takes `::`
(`notes/enums-2026-12-15.md`). For an accessor or a short lambda, neither decided:
- **`&.name`**: `&` is the function, not its call (`&total`), `.name` the member step, so
  `List.map(people, &.name)` is `(p) -> p.name`, Ruby's `&:name`. Free (`main` refuses `&.`).
  `&name` alone is taken: the scope's function `name` as a value (`List.map(ks, &name)` compiles).
  It stops at member chains: `&.price * 2` isn't one.
- **`$`, the implicit argument**: `List.map(ks, $.name)`, `List.filter(ps, $.age > 30)`,
  `List.map(ks, $ * 2)` (Swift's `$0`, Kotlin's `it`, Scala's `_`). It subsumes `&.`, and its type
  comes from where it's passed, as a lambda's param does. The rule to state: the arg slot directly
  holding it is the lambda (`f(g($ + 1))` is `f(g((x) -> x + 1))`); a `$` in a nested lambda, or
  in no arg, is refused. It gives up `notes/at-sigil-internal-and-quoted-names-2026-11-12.md`'s
  "`$` is not a source sigil": no name collides (`$` is a value, not a name), but one glyph would
  read "the argument" in source and "an intrinsic" on the wire. The user's to decide.

Either is told from a tap after a call by its first token (`(.` a tap, `(&.` or `($` a lambda).
A trailing arg after a call's parens takes a space on `main` (`List.map(ks) (k Integer) -> { … }`;
`List.map(ks)(&name)` reads as a call of `map`'s reply), so a trailing one is
`List.map(ks) ($.name)`; inside the parens it needs no rule.

## Open

- The tap's spelling is tentative; the table above holds the others.
- A short lambda's spelling (`&.name` or `$`).
- A chain's error reply: which step failed (open in the chain note).
- Migration: every target's one wire crossing, the plover fixtures, the reply-shape matrix's `wire`
  messages. The third change to the op's form in a week: settle all of it before building.
