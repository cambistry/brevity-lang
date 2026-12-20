# Syntax Crib

LLM orientation: compact current syntax patterns for generating Brevity.

## Actor File

```brevity
state *Text = "ready"

@status = () -> value: state
```

## Public Handler

```brevity
@ping = () -> ok: true

@echo = (text: Text) -> :text
```

## The Request's `fr`

A second group after the params binds fields of the request. Only `fr`, a Text: the address as it arrived, or the calling scope's for a direct local call. The caller doesn't pass it.

```brevity
@make = (kind Text)(:fr) -> { return kind + " for " + fr }
@who = ()(fr: f) -> f
Box = (value Integer)(:fr) -> *{ maker Text = fr }
```

## Lineal Handler

```brevity
@add = (
  a: Integer
  b: Integer
) -->
  sum Integer = a + b
  return :sum
end @add
```

A lineal body runs from `-->`, which ends its line, to its closer on a line of its own: `end` and the binding's name as written (`end @add`; `end #helper` for `#helper`, `end helper` for `helper`), or the end of the file. A class's opens the same way: `Box = *(seed Integer) -->` … `end Box`, and a singleton's with `actor -->` or `^ -->`.

## Private Helpers

```brevity
#double = (n Integer) -> result: n * 2

@go = {
  :result Integer = #double(21)
  return :result
}
```

## Ref Cell

```brevity
count *Integer = 0
count <- count + 1
```

## By-Ref Parameter

```brevity
count *Integer = 0

@bump! = {
  inc! = (target *Integer) -> { target <- target + 1 }   \ writes the caller's cell
  inc!(*count)
  return value: count
}
```

## An Actor With a `new`

`Box` is an actor whose `new` builds actors; the ones it builds are of class `Box`.

```brevity
Box = (seed Integer) -> *{
  value *Integer = seed

  @get = () -> value: value
}
```

## Actors as Values

An actor is a value: its address. A declared actor (`Box`, a singleton, the file) is tagged `*` on the wire; one a `new` built is tagged with its maker (`:Box`).

```brevity
@pass = {
  k = Box                        \ bound statically: k(1) is Box(1)
  j Actor = echo(k)              \ `Actor`: any actor
  b = j(2)                       \ `$new` to the actor j holds
  return j
}
echo = (k Actor) -> k
make = (k (seed Integer) -> *{ get () -> (value: Integer) }) -> k(1)  \ its constructor profile
```

## Composition (`^`)

```brevity
Tagged = Box ^ (value Integer, tag: Text) -> *{         \ parent, then its own params
  super(value)                                       \ Box's constructor runs here
  @tag = () -> tag: tag
}
Same = Box ^ (value Integer) -> *{ super }              \ the args as received; super() passes none
Both = A ^ B ^ (n Integer) -> *{ super[A](); super[B]() }  \ several parents; later wins
Plain = Box^                                         \ a new actor with a `new`, no changes
Mixed = A ^ B                                        \ two parents, no changes
Extra = Box ^ *{ @more = () -> 1 }                      \ body, no params
Over = Box ^ *{ h = () -> base::h() + 1 }               \ the parent layer's protected h
Again = Box ^ *{ h = (n Integer) -> super * 10 }     \ in h, super is base::h(n); in @h, base.h(…)
Blocked = Box ^ { @f = { x Integer = super + 1; return x } }  \ a block extends the parent's block: super is its f
Up = Box ^ *{ @g = () -> class::base::h() }              \ the running class's parent's class-block h
Pick = A ^ B ^ *{ @get = () -> base[A].get() }          \ parent A's public @get
Counted = (n Integer) -> *{} ^ { @total *Integer = 0 }  \ a constructor, then its singleton (class members)
Headed = actor { @total *Integer = 0 } ^ *{}         \ a singleton head; `actor` only begins a definition
```

`base` is valid only before `::`, `.` or `[`, so a cell, local, param or `use` binding can't be named `base`; `@base`, `x.base` and a key `base:` are fine.

A subclass with its own constructor takes its own params only and calls `super` once on every path (never in a loop); a base name read before that line is an error. Never calling it builds no base, which needs the parent's whole public interface defined in the subclass (by name and arity). With no constructor of its own (`Box^`, `A ^ B`, `Box ^ *{ … }` with no `super`) it takes its parents' params. `super = …`, `super.x` and `super::x` aren't forms.

## Dependencies (`use`)

```brevity
use DB = "/services/db"

@query = (key: Text) -> {
  :value Text = DB.lookup(:key)
  return :value
}
```

Calls are checked against the dependency's service document, which the host supplies (`extract()` renders one from any file). An inline claim, `use DB = "/services/db" as { … }`, stands in for the document; it's mainly for tests.

## `use` in an inner scope

```brevity
@lookup = (key: Text) -> {
  use DB = "/services/db"                \ binds all of @lookup
  :value Text = DB.get(:key)
  return :value
}
```

The entry is the file's, granted at load. The name binds its whole scope and the scopes inside it, shadows an outer binding, and is unknown elsewhere.

## `use("…")` in value position

```brevity
@render = {
  :div, p: para = use("HTML")            \ scoped to @render
  n Integer = use("./svc").n()          \ used directly
  return div()
}
```

The source is one string literal. Each `use("…")` is hoisted into the manifest, one entry per source (shared with a `use` statement's). Its binding is the ordinary `=`, scoped where it's written. So is a body-form destructure of a dependency, `:div = HTML`.

## Silent Dependency Call

```brevity
use Log = "/services/log"                 \ its doc: write. (message: Text) => .

@record. = (message: Text) -> {
  Log.write(:message)...
}
```

## Remote Actor

```brevity
use Thing = "./thing"                     \ its doc is a constructor profile

t = Thing(a: 5)

@go. = { t.ping... }
```

A public builder in another file is taken by name: `use :Counter = "./counters"`, then `Counter(…)`.

## `a`, `@a`, `#a`

Inside an actor these are three different names, for functions and declared actors alike. Each may be declared beside the others, and a call reaches only the one it spells. Outside, only `@a` is exposed: it's `a` on the wire (`a` is `~a` and `#a` is `#a`, both in-process only), and `.a` in the Brevity that calls it.

```brevity
@Box = () -> *{ @who = () -> "public" }
Box = () -> *{ @who = () -> "private" }
@Sub = @Box ^ *{}               \ superclasses and types use the same name

@go = {
  a = @Box()                     \ the public actor's new
  b = Box()                      \ the private one's
  c @Box = @Box()
  return 1
}

@status = () -> "public"
status = () -> "private"
@check = { return @status() }    \ @status; `status()` would be the private one
```

Two declared actors can't have names that differ only by case (`Box` and `box`). A keyword (`over`, `if`, …) can't be a bare name, but `@over`, `#over`, a key (`over: 1`) and a member (`x.over()`) can.

## A Public Actor From Another File

A file's public actor with a `new` (`@W = () -> *{ … }`) is built through the file, or imported by name. Bind it before use. One named with `!` keeps the `!` at the call, and its type doesn't.

```brevity
use Svc = "./svc"
use :Item, :Widget! = "./other"

@go! = {
  c = Svc.Counter(5)             \ the shared Svc actor makes it
  s = Svc()
  d = s.Counter(5)               \ this Svc makes it
  i = Item()
  w Widget = Widget!()           \ counts as a write
  return 1
}
```

## Type

```brevity
term Point(Integer, Integer)       \ positional fields: bare types
term Pair(x: Integer, y: Integer)  \ named fields

@first = {
  a, b = ...Point(1, 2)           \ positional fields from its spread
  return result: a
}
@x = () -> result: Pair(x: 1, y: 2).x  \ named fields by name

W = () -> *{
  term X(Integer)              \ W's type: bare inside W
  @make = () -> X(1)
}

@y = {
  w = W()
  a = W::X(2)                     \ reached through the actor W
  b = w::X(3)                     \ or an actor of it
  p W::X = w.make()
  (n) = p
  return result: n
}

@z = () -> result: Svc::Point(1, 2)  \ a service's type, without importing it
```

## Core Methods

```brevity
name *Text = " ada "

@go! = {
  u Text = Text.upper("hello")
  n Integer = List.size([1, 2, 3])
  h Text = Blob.to_hex("hello")
  name.trim!                      \ a built-in `!` method writes the cell
}
```

## Reply Forms

```brevity
@a = { return result: 42 }
@b = (value: Integer) -> { return :value }
```

## Return Paths

A doc shows every path. Paths with the same slots merge, and others alternate, with `self` last.

```
f (Boolean) -> (Integer | Text)            \ if b { return 1 }; return "x"
f (Boolean) -> (a: Integer) | (Integer)    \ if b { return a: 1 }; return 2
f! (Boolean) => (Integer) | self
g (Boolean) -> (Anything)                  \ a path whose type can't be inferred
```

An annotation on a call has to hold for every path, and a destructured key has to be in every shape.

```brevity
x Integer | Text = f(true)
y Integer = f(true) as Integer             \ fails the call if it's not an Integer
z Integer = Svc.t()                        \ a remote reply is checked, with or without `as`
w Integer = pick(1)                        \ an overload: every clause the args could select
v Integer = f() + 1                        \ a call in an expression, by its positional returns
u Integer = y                              \ a name: an error only if no member of its type fits
```

`as T` renders a value as T or fails the enclosing call with an `ex`, which can't be caught. It never parses or stringifies.

```brevity
1 as Float                                 \ converts; so does 1 as Decimal
t as Blob                                  \ Text and Blob convert both ways
x as Integer                               \ a whole Float or Decimal passes, 1.5 fails
"x" as Integer                             \ compile error: no such rendering
c as Integer                               \ an actor is asked, through its `as Integer`
f() as (Integer, k: Text)                 \ the whole reply, as its shape
```

## Effects: `!`, `.` and No Mark

A function's name says whether it writes. A function that writes must be named `!` or `.`, and one named `!` must write. No mark means read-only, and the compiler holds it to that.

```brevity
n *Integer = 0

@total = () -> n                            \ no mark: read-only, tail return
@inc! = (i Integer) -> { n <- n + i }       \ `!` writes; falling off the end returns self
@take! = {                               \ `return v` returns v
  v Integer = n
  n <- 0
  return v
}
@put! = (i Integer) -> { return n <- i }    \ `<-` as a value: the cell's new value
@reset. = { n <- 0 }                     \ `.` is silent: no reply
@clear! = { @reset... }               \ `...` launches it without waiting
```

- **A `!` body has no tail return.** A final value (`n`, `n + 1`, a bare `self`) is an error: write `return n`, or delete it. A final write or `!` call is fine.
- **Every path agrees.** `return v` on one path and falling off the end on another is an error: write `return self` on the second.
- **A read-only body's tail is its value**, as before.
- **Parens are optional on a call with no args:** `c.total`, `@total`, `c.inc!.total`, `c.inc!...`. A silent call never writes its dot: `@reset...`, `c.put(1)...`. The function itself is `&total`, never a bare name or `total as Function`.
- **Writes are:** `<-`, `<|`, `>>` on a cell that outlives the call; a call to a `!` or `.` function; a dependency call its doc marks `=>`; a built-in `!` method on a cell.
- **Not writes:** cells local to the call, `untracked` state, and calls on an actor this function just made, if they write only that actor.
- **An actor whose `new` writes while constructing is named `!`**, and so is the call: `w W = W!()`. Its actors are typed `W`.
- **A discarded read is an error:** `@total()` alone as a statement.

## Effect Arrows

`->`, `=>` and `~>` state an effect in signatures only: doc entries, function types, type fields. A body's arrow is always `->`, so `(i Integer) => i` is an error. The compiler never reads an effect from a name in a doc.

Store's service document:

```text
{
  get (key: Text) -> (value: Text)                    \ reads
  peek (key: Text) ~> (value: Text)                   \ claims to read, unchecked
  me () -> self                                       \ identity
  put! (key: Text, value: Text) => (count: Integer)   \ writes, returns a value
  add! (value: Text) => self                          \ writes, returns self
  take! (Boolean) => (Text) | self                    \ either; can't be chained on
  log. (Text) => .                                    \ writes, silent
}
```

```brevity
use Store = "Store"

@glance = (key: Text) -> {
  :value Text = Store.peek(:key)         \ its own doc says `~>` too
  return :value
}

@save! = (key: Text, value: Text) -> {
  Store.add!(value).add!(key)
  :count Integer = Store.put!(:key, :value)
  Store.log("saved")...
  return :count
}
```

- **Errors:** `-> .`, `~> .` (nothing to read: write `=> .`), `~> self` (write `=> self`, or `-> self` for the identity), `-> (self)` (no parens), `self | (T)` (self goes last).
- **`~>` spreads:** any function in the file that reaches a `~>` gets `~>` in its own doc. Use `~>` in a hand-written doc unless you own the implementation.
- **A function-typed param states its contract.** `(f (Integer) -> ())` takes only a read-only function, `(f (Integer) => ())` takes one that writes.
- **A type field's name matches its arrow:** `run! (Integer) => self`, `go. () => .`, `q () -> (Integer)`.
- **Generated docs** carry the arrows: `inc! (Integer) => self`, `take! () => (Integer)`, `reset. () => .`.

```brevity
n *Integer = 0

run! = (f (Integer) => ()) -> { f(1) }       \ `=>` slot takes a function that writes
inc! = (i Integer) -> { n <- n + i }

@go! = {
  run!(&inc!)                            \ by reference: `&name!`, never a bare name
  run!((i Integer) -> { n <- n + i })       \ inline, in a `=>` slot: falls off the end
}
```

## `untracked`

Writes that don't count as effects: logs, metrics, caches. It marks cells, functions and nested actors, and crosses into docs. An `untracked` function may only write `untracked` state.

```brevity
use Log = "logger.js" as {
  untracked write. (Text) => .         \ stated by the importer
}

Cache = () -> *{
  hits *Integer = 0
  @hit! = { hits <- hits + 1 }
}

untracked calls *Integer = 0             \ a cell
untracked @note. = (m Text) -> {            \ a function
  calls <- calls + 1
}
untracked cache = Cache()                \ a nested actor

@get = (key: Text) -> {                     \ still read-only
  calls <- calls + 1
  @note(key)...
  cache.hit!()
  Log.write(key)...
  return 1
}
```

Its doc lists `untracked note. (Text) => .`. `untracked` is reserved only as a local name: `@untracked`, a member `x.untracked` and a key `untracked:` are fine.

## Chains

A `!` call that falls off the end returns its receiver, so the next link is a call on the same actor. Bind first when a link returns a value.

```brevity
Counter = () -> *{
  n *Integer = 0
  @inc! = (i Integer) -> { n <- n + i }
  @take! = {
    v Integer = n
    n <- 0
    return v
  }
  @total = () -> n
}

@go = {                                  \ writes only an actor it made: read-only
  c = Counter()
  t Integer = c.inc!(1).inc!(2).total()
  v Integer = c.take!()                  \ returns a value: bind it, don't chain on it
  return t + v
}
```

```brevity
n *Integer = 0
@inc! = (i Integer) -> { n <- n + i }
@total = () -> n

@go! = {
  @inc!(1).inc!(2)                       \ on this actor: the whole statement
  v Integer = @inc!(1).total()           \ or the whole value
  return v
}
```

- **Chaining on a value is an error:** `c.take!().total()`, and any call on a doc's `(T) | self`. Bind the result first.
- **A chain on this actor must be a statement's whole value.** `@inc!(1).total() + 1` is an error: bind `@inc!(1).total()` first.
- **Passing or storing a fresh actor before writing it** ends the exemption: the function then needs `!`.

## Imports for Details

- [Writing Brevity Quickly](./LLM_WRITING_BREVITY.md)
- [Test-Backed Language Notes](../__tests__/README.md)
- [Core Type Methods](../__tests__/core_types/methods.md)
