# Brevity Language Overview

Brevity is an actor-first language for the Contextual Actor Model, or CAM. CAM
is the idea that programs are trees of contextual actors that communicate by
messages. Brevity gives that model a compact source form.

For the conceptual introduction, start with [docs/CAM.md](./docs/CAM.md). For
the runtime value/actor distinction, see
[docs/VALUES_AND_ACTORS.md](./docs/VALUES_AND_ACTORS.md). For test-backed,
LLM-oriented feature notes, start with [__tests__/README.md](__tests__/README.md).
For source generation patterns, use
[docs/LLM_WRITING_BREVITY.md](./docs/LLM_WRITING_BREVITY.md) and
[docs/SYNTAX_CRIB.md](./docs/SYNTAX_CRIB.md).

## Current Center

- The file is the actor.
- `@name` defines a public message handler.
- `#name` defines a private function.
- `use` declares the file singleton's DI (dependencies and load-time params);
  `use("source")` is the same in value position, scoped where it's bound. `use!`
  also brings the actor into existence.
- `Name = *(...) -> { ... }` declares an actor with a `new`, which builds actors.
- `term Name(...)` declares a value type (constructs values).
- `*Type` marks a mutable cell or actor-shaped binding.
- `*Name(...)` asks the named actor's `new` for an actor.
- Argument lists can be positional, named, or mixed on both input and return.

## Values and Actors

Brevity has two runtime categories. A **value** is what a type constructs:
pass-by-value, immutable, no address. A scalar (`5`, `"hi"`) is a value. A
shaped datum (`Point(1, 2)`, `[1, 2, 3]`) is a value. An **actor** is
addressable, mailboxed, possibly stateful. Mutation lives on the actor side, in
cells. An actor is a value too, passed as its address: `k = Box` holds the
actor `Box`, typed `Actor`.

There are no classes, only actors. An actor with a `new` builds others, and
the actors it builds are of its class: that relationship is all "class" means.
An actor built by `Box`'s `new` is tagged `:Box` on the wire; an actor no `new`
built (`Box` itself, a singleton, the file) is tagged `*`. See
[notes/actors-not-classes-2026-11-18.md](./notes/actors-not-classes-2026-11-18.md).

The prefix `*` sigil promotes a value to an actor. `Point(1, 2)` is a value;
`*Point(1, 2)` is an actor. `Integer` is a value type; `*Integer` is an actor
cell. The same sigil marks a constructor block (`*(params) -> { ... }`) as
actor-producing rather than value-producing.

For the full vocabulary and runtime axis, see
[docs/VALUES_AND_ACTORS.md](./docs/VALUES_AND_ACTORS.md).

## Public Surface

Handlers are the public message surface of the actor.

```brevity
@ping = () -> status: "ok"

@add = (a: Integer, b: Integer) -> sum: (a + b)
```

Multiple handlers may share a name. Dispatch is based on message shape and type
attestation.

## Arguments and Replies

Brevity treats an argument list as a real data shape. A handler or function can
accept positional args, named args, or a mixed list:

```brevity
@mix = (left Integer, right: Integer) -> total: (left + right)
```

The same idea applies to replies. Brevity does not only return one scalar or
one shaped value. It can return a full positional, named, or mixed argument
list:

```brevity
pair = (a Integer, b Integer) ->(a, b)

summary = (n Integer) -->
  doubled Integer = n * 2
  return (
    n,
    :doubled,
    label: "done"
  )
end summary
```

Call sites can destructure the returned list directly:

```brevity
@pipe = () -->
  v Integer, :doubled Integer, label: lbl Text = summary(5)
  return :v, :doubled, :lbl
end @pipe
```

This is one of Brevity's data-piping tools. A call can pass through a
structured bundle of positionals and names without immediately collapsing it
into an actor, record, or ad hoc value. The wire-level `op` and `re` fields use
the same message-shaped idea.

## Tuples

That bundle is a tuple: positionals, then named fields, in parens. Parens build
one wherever a value stands, and its type is its shape, written in the same
form. A shape types a function's args and reply, never a bound name: a name
holds a tuple built and bound untyped, or a value of a named type
(`term Pair(Integer, Integer)`, then `o Pair`). A bind takes one value: a
call's several are taken apart (`a, :k = f(n)`). `Tuple` names
nothing: there is no tuple type or constructor beyond the shape.

```brevity
p = (1, k: "a")                        \ a tuple, of the shape (Integer, k: Text)
n, :k = p                              \ taken apart by a destructure
```

`(5)` is `5`; `(k: 1)` is a tuple. A tuple travels by value and has no address:
state that groups values takes a named type (`term Pos(x: Integer, y: Integer)`, `pos *Pos`). Keys computed at
run time are Map's.

## Surface Forms and Effects

Brevity has dense delimited forms and spacious lineal forms. They are surface
choices for the same underlying callable model. A body after params follows its
arrow: `->` for one expression or a braced body, `-->` for a lineal body, which
runs to its closer (`end` and the binding's name, as written) or the end of the
file.

```brevity
@double = (n Integer) -> result: n * 2

@doubleBraced = (n Integer) -> {
  return result: n * 2
}

@doubleLineal = (
  n Integer
) -->
  return result: n * 2
end @doubleLineal
```

Replying functions yield a value with `return`, or implicitly from a one-liner
`->` arrow body (as `@double` above). An effect-only (silent) function is named
with a glued `.` and sends no reply; its type is `(…) => .`. A silent call ends
in `...` (fire-and-forget), and the ellipsis stands for the dot, so a call never
writes it (`fire...`, `Log.write(:message)...`):

```brevity
use Log = "/services/log" as {
  write. (message: Text) => .
}

@notify. = (message: Text) -> {
  Log.write(:message)...
}
```

A bare `return` exits a silent function early; `return value` is an error.

Parens are optional on any call with no args: `c.total`, `@total`, `bump!`,
`c.inc!.total`, `c.inc!...`. A bare name of a function is therefore a call; the
function itself is `&total`.

A function that writes is named with a glued `!`, which is part of its name:
`c.inc!(5)` and `c.inc(5)` are different members. A `!` function has no tail
return. Falling off the end returns `self`, and `return v` returns `v`:

```brevity
C = *{
  acc *Integer = 0
  @inc! = (i Integer) -> { acc <- acc + i }     \ returns self
  @take! = {
    v Integer = acc
    acc <- 0
    return v
  }
  @total = () -> acc
}

@go = () -> C().inc!(5).inc!(2).total
```

A final value in a `!` function is an error, because it would be discarded. So is a
value on one path and falling off the end on another: write `return self` on the
second. `self` is a value anywhere, the actor's own address. On the wire a self-return is
`{ re: '#<:>', ty: ':' }`: an address is a reply's one value, as any other is, and
`#<:>` is the sender's own address in local form, `:` its class. Its parent
promotes it, like any other local address, and adds its maker's address in `ty`:
`{ re: '#<:Counter:1>', ty: ':Counter' }`. An actor no `new` built (the file, a
singleton) tags its own `*`.

A signature's arrow states its effect, in service docs and function types. A name
is never interpreted:

```
total () -> (Integer)        \ read-only
me () -> self                \ identity
guess () ~> (Integer)        \ purported read-only, not guaranteed
pop () => (Item)             \ writes, returns a value
sort (by) => self            \ writes, returns self
log (Text) => .              \ writes, silent
```

The compiler checks this. A function that writes must be named `!` or `.`, so a missing
suffix is a guarantee. Local cells don't count, nor do writes to an actor created in the
same function before it's passed on.

`untracked` before a declaration or doc entry says its writes don't count, for logs,
metrics and caches. It applies to cells, functions and nested actors:

```brevity
untracked hits *Integer = 0

@get_value = {
  hits <- hits + 1     \ still read-only
  return value
}
```

## Actors with a `new`, and Dependency Context

`Box = *(params) -> { … }` declares the actor `Box`, whose `new` builds actors. The
constructor block is marked with `*`:

```brevity
Box = *(value Integer) -> {
  @get = () -> value
}
```

The `*` on the body marks the form as actor-producing. The `(value Integer)` is
the constructor's header — the params `new` accepts. The `*{ ... }` is the
constructor block — where state cells, handlers, and projections are declared.

`^` composes: `Over = Box ^ *{ … }` has `Box` as its parent. A subclass and its
parents are one actor, and a bare name means the bottom-most definition. `base`
reaches the parent layer's own: `base::h()` its protected `h`, `base.get()` its
public `@get`, `base[A]::h()` parent `A`'s when there are several. `base` is
reserved, so it can't name a cell, local, param or `use` binding; it can still
be a member (`@base`, `x.base`) or a key (`base: 10`).

A subclass with a constructor of its own takes its own params only, and builds
its base with `super`: the parent's constructor runs at that line, with the args
it passes. A base name read above the line is an error.

```brevity
Tagged = Box ^ *(tag Text, value Integer) -> {
  super(value * 2)      \ Box's constructor runs here
  @tag = () -> tag
}
Same = Box ^ *(value Integer) -> { super }   \ the args as received
```

Bare `super` passes the constructor's args as received, `super()` none, and
`super[A](…)` builds parent `A` when there are several. It's called once on every
path, or on none: not in a loop, not twice, and not on only one branch of an `if`.
A constructor that never calls it builds no base: the parent's state isn't there
and its constructor doesn't run. That's legal only when the subclass defines the
parent's whole public interface (each public function and cell, by name and
arity), so it still stands in for the parent; it can't use the parent's other
names, `super`, `base::` or `base.`. The parent's class block is still reachable. A subclass
with no constructor of its own (`Box^`, `A ^ B`, `Box ^ *{ … }` with no `super`)
takes its parents' params.

The parent's constructor body runs at the `super` line (first, for a subclass with
no constructor of its own), and may reach the subclass through late-bound names. A
path from it to a cell declared below that line is a compile error, followed through
calls and overrides, and across parents: one parent's body can't reach, through the
child, a cell of a parent built below it.

```brevity
T = *{ got Integer = probe(); probe = () -> 0 }
U = T ^ *(k Integer) -> {
  super()
  marker Integer = k     \ error: T's body calls probe at the super line
  probe = () -> marker      \ fix: declare marker above super
}
```

In a function, `super` calls the parent layer's same function: in `h` it's
`base::h(…)`, in `@h` `base.h(…)`, with the same arg rules. It dispatches over the
parent's clauses, and the parent's code it runs still uses the subclass's
overrides. In a lambda inside `h`, `super` is `h`'s.

```brevity
Over = Box ^ *{
  h = (n Integer) -> super * 10        \ Box's h with n
  @get = () -> super() + 1                \ Box's @get, with no args
}
```

With several parents, write `super[A](…)`. `super` can't be declared or set, and
`super.x` / `super::x` aren't forms: those are `base.x` / `base::x`.

A class's members block (`C = *(…) -> { … } ^ { members }`) is its class block. A
subclass with a block of its own extends its parent's block by delegation: the two
are separate actors, and the parent's functions aren't copied. As it's built, the
block registers with the parent block (`$extend`, with the parent's names it
overrides or redeclares). A call to it for a function it doesn't define runs at the
parent, for it (`as`): late-bound, so the parent's code uses the block's overrides
and the cells it redeclares, by calling back to it. A cell it doesn't redeclare is
the parent block's one cell, read and written there; one it redeclares is its own.
`super` in a block's function, and `base::h()`, run the parent block's same function
for it; `base::count` is the parent block's own cell; `A.f()` named explicitly runs
as the parent, with the parent's own names. An actor of the class reaches an
inherited block cell through its own class's block, which forwards it.

`class::base` is the running class's parent (Ruby's `self.class.superclass`): in
`T`'s code running for a `U`, it's `T`. `class::base::h()` reaches the parent's
class-block `h`, `class::base.f()` its public `@f`, and `class::base(…)` builds a
separate actor of the parent class. With several parents, write the parent's name.
`class.base` is still a public member `@base`.

```brevity
A = *{} ^ { count *Integer = 10; @f = () -> count }
B = A ^ { count *Integer = 20; @f = { x Integer = super + 1; return x } }   \ B.f() is 21
```

The file actor is a singleton, built once at load. It needs no header: it
declares its DI with `use`, anywhere in the file. A `use` in an inner scope is
still the file's entry, but its name binds only in that scope:

```brevity
use Remote = "Remote" as {
  get (url: Text) -> (response: Text)
}

@fetch = (url: Text) -->
  :response Text = Remote.get(:url)
  return :response
end @fetch
```

The call to `Remote.get(:url)` is source-level syntax for a typed CAM message
to the declared dependency.

In value position, `use("source")` is the same dependency, bound by an ordinary
`=` and scoped where it's written, so it works in inner scopes too:

```brevity
@fetch = (url: Text) -> {
  remote = use("Remote") as { get (url: Text) -> (response: Text) }
  :response Text = remote.get(:url)
  return :response
}
```

It is still hoisted into the file's manifest, one entry per source, so the
manifest lists every dependency the file has.

An actor another file names comes into existence with the first message sent to
it, and a `use` alone sends none. `use!` is `use` that also brings the actor into
existence where it's evaluated, for a file loaded for what its body does. Both
forms take it:

```brevity
use! Audit = "./audit"
@register! = { Registry.add(use!("./plugin")) }
```

It doesn't wait for the actor's body, and on an actor that exists it does
nothing. A function holding one writes, so it's named `!` or `.`.

## Ref Cells

Mutable actor state is explicit. A `*Type` binding declares a cell:

```brevity
count *Integer = 0

@inc! = {
  count <- count + 1
  return value: count
}
```

The `<-` operator writes a new value into the cell. The cell's identity is
preserved; only its content changes.

A write is one-way: `c <- n` sends it and goes on (`$set.` on the wire, `<|` sends
`$update.`). To wait for it to land, write `c <-- n` (`c <|| args`), which sends `$set`
(`$update`); its reply is the address written, `#<:c>`, typed `*Integer`. A write whose
value is used waits too: `_ = c <- n`, a body's last line in parens, `(c <- n)`, and a
typed function's tail write, which replies `c` as its type says: `: Integer` is the
value, read after the write lands.

```brevity
total *Integer = 0

@add! = (n Integer) : Integer -> total <- total + n   \ replies the new total
@note! = (n Integer) -> { total <- n }                 \ one-way; replies self
```

A write in parens is a value, so one on a line of its own that isn't the body's last is
an error: nothing uses it.

Pass the cell itself with `*name` at the call site (the `*` grants write
capability on the receiving side):

```brevity
count *Integer = 0

@bump! = {
  inc! = (target *Integer) -> { target <- target + 1 }
  inc!(*count)
  return value: count
}
```

## Remote Actors

A remote actor binding uses `*Name(...)`. Construction asks the remote actor's
`new` — a `$new` CAM message is sent to the dependency address; the reply carries
the actor's address:

```brevity
use WebView = "WebView" as *(path: Text) -> {
  open. () => .
}

view = *WebView(path: "/main")

@open. = { view.open... }
```

The returned actor address remains messageable.

## Types

Types declare value shapes with `::`:

```brevity
term Point(Integer, Integer)
term Pair(x: Integer, y: Integer)

@first = {
  (a, b) = Point(1, 2)
  return result: a
}
@x = () -> result: Pair(x: 1, y: 2).x
```

A positional field is a bare type, read by positional destructuring; a named
field is `name: Type`, filled and read by name. Type field access is local
value access, not a CAM round trip. A `Point(1, 2)`
is a value. An `*Point(1, 2)` is an actor with the same shape.

## Conditions

A condition (`if`, `repeat while`, each operand of `and`, `or`, `not`) takes a
`Boolean`, its truth, or a value that may be null of another type, a presence
test that narrows the name. A `Boolean?` is refused, since null and false would
read alike: say which is meant. `and`, `or` and `not` give a `Boolean`.

```brevity
b = List.first(boxes)            \ b Box?
if (b) { return b.who() }        \ present: b is a Box inside
f = List.at(flags, i)            \ f Boolean?
if (f == true) { … }             \ or 'f ?? false', or 'f != null'
```

See [notes/boolean-conditions-2026-12-15.md](./notes/boolean-conditions-2026-12-15.md).

## Data and Collections

Core scalar and collection behavior is documented beside the tests:

- [Core Types](__tests__/core_types/index.md)
- [Core Type Methods](__tests__/core_types/methods.md)
- [Text Methods](__tests__/core_types/text_methods.md)
- [List Methods](__tests__/core_types/list_methods.md)
- [Blob Methods](__tests__/core_types/blob_methods.md)

Use type calls for pure operations, receiver calls for value-returning reads,
and bang calls for same-family mutations on `*Type` cells.

## Host API

The JavaScript host API is intentionally small:

```js
import { extract, compile } from 'brevity-lang';

const { ast, interface: iface } = extract(source);
const output = compile(ast, { target: 'js' });
```

`extract(source)` returns `ast`, `interface.params`, and `interface.service`.
`compile(ast, options)` validates and emits target code.

## Current Emphasis

If you are trying to understand Brevity quickly, start here:

1. The file is the actor.
2. `@` is the public message surface.
3. `use` declares the file singleton's DI: who it can talk to.
4. `*Type` is an explicit cell, actor-shaped state, or actor-shaped binding.
5. CAM messages are the common model across local, remote, test, and lifecycle
   behavior.
