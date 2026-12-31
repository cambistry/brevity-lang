# Write access crosses a border only by a `+` — 2026-12-29

From a design conversation with the user. Replaces, in `actor-pointers-2026-11-27.md`, the
repointing form `*cref <- b` and `cref <- v` as the actor's `set`. Settles what
`capability-sigils-2026-05-16.md` left open: the call's write mark stays, spelled `+`, not `*`. Extends
`granted-entries-2026-12-01.md`'s grant from cells and entries to actors.

## Decided

### Value, address, writable address

| Type | What is held | Written? |
|---|---|---|
| `Integer` | a value | no |
| `&Integer` | an address: a cell, messaged directly | no |
| `*Integer` | an address: a cell, messaged directly | yes |

For an actor there is no value to copy: its bare type is the actor itself.

| Type | What is held |
|---|---|
| `Box` | the actor, its writers callable |
| `&Box` | the actor, read-only |
| `*Box` | a cell holding a Box: it can be given another |

So a param `z Box` may call the Box's writers, `z &Box` only its readers, and `z *Box` takes a cell.

### `as` keeps the access it's given

It neither adds write access nor takes it away: for `z &Box`, `z as Box` is still read-only. So is a
name bound to it (`y Box = z`), and so is passing it on.

### A scope has full access; a border needs a grant

An actor or a cell may be written anywhere in the lexical scope that holds it, inner scopes included.
Passing it to a function, in this file or another, crosses a border, and there a bare name grants no
writes. `+` does:

```brevity
a = A()
a.messitup!()             \ fine: the scope that made it
B = *{ @go! = () -> { a.messitup!() } }     \ fine: an inner scope

fn!(+a)                   \ the grant
fn!(a)                    \ to a param that writes: a compile error
```

**Why the mark, when the function's `!` is required:** `!` says that something is written, not that
this argument is. It matters most for another file's function, whose body the caller can't see.

### At a call, `+` is the grant, and the param's type says of what

```brevity
f(+a)       \ to z Box:      may call a's writers
f(+cell)    \ to z *Box:     may put another Box in the cell
f(+n)       \ to x *Integer: may write the cell
f(+c[k])    \ to x *Text:    may write the entry
f(a)        \ to z &Box:     read-only, no grant needed
f(a)        \ to z Box:      a compile error, no grant
```

A bare name goes only to a param that can't write: `Integer`, `&Integer`, `&Box`. The cost: a function
that only reads an actor should say `&Box`, or its callers must grant.

**`&` passes the address, read-only** (the user): `f(&n)`, `f(&a)`, as `f(&c[k])` does already. A param
that says `&` takes a bare name too, so there the mark is only for the reader. It is needed where the
param doesn't say: `f(n)` to an `x Anything` passes the number, `f(&n)` the live cell. It never grants
writes, so `f(&n)` to a `*Integer` param and `f(&a)` to a `Box` one are compile errors. So is `f(&n)`
to a plain `Integer` param: an address where a value is asked for, never read quietly. `&double`, a
function passed, is the same mark in the same sense: the thing itself, not what it gives.

**A `+` to a param that only reads is a compile error:** `f(+n)` to `&Integer`, `f(+a)` to `&Box`, as a
cell's grant to a `&` param is today. It grants what the function says it won't use, so it is a mistake
about the function, or left over from when it wrote.

**Why not `*`:** it means a cell in a type, and makes one in an expression (`f(*Box(0, 0))`), so
`f(*a)` of an actor said "cell" where there is none. `*` means only a cell. That `+` looks out of
place in an arg is wanted: a grant should be seen.

**Where it stands:** at the head of a whole arg, positional or named (`x: +n`), on a name or an entry.
A leading `+` has no other meaning (`+5` is refused), so it takes nothing from arithmetic. `f(a +b)` is
addition, as it reads; an arg on a line of its own may start with `+`, since a line that does so
doesn't go on from the one above.

### `<-` writes the name it's given

| Written | Means |
|---|---|
| `cell <- Box(1, 1)`, `cell *Box` | puts another Box in the cell |
| `box <- v`, `box Box` | sends `v` to that Box's `set`; refused if it has none |
| `(cell as Box) <- v` | the `set` of the Box in the cell |

- `*cell <- …` is not a form. A cell of an actor is written as every other cell is.
- `b Box = Box(0, 0)`, then `b <- Box(1, 1)`, is refused: `b` has no `*`, and Box no such `set`.
- The parens in `(cell as Box) <- v` are optional: `as` binds tighter than `<-`, so `cell as Box <- v`
  is the same. Asking for them is a linter's business. The type is an actor's: `n as Integer <- 5` is
  refused.
- `(cell as Box)` is the inline form of `box Box = cell`, then `box <- v`. `set` is not public, on
  purpose, so there is no `cell.set(v)`.

**Why:** the leading `*` existed because a bare name had two targets, the pointer and the actor. The
declaration now says which. The cost: changing `cell *Box` to `cell Box` changes what `cell <- v`
does, and where Box's `set` takes a Box both compile.

## Rejected

- **No mark at the call,** the param's type deciding alone: the caller can't see which argument may
  be written.
- **`&b <- v` for the actor's `set`:** a write through the read-only mark.
- **`box = ...cell`, `(...cell) <- v`:** a bare `cell` is already the actor it holds, and `...` reads
  as that actor's parts.
- **Other marks for the grant:** `!a` is "not", `a!` a name; `&!a` sits too near `&bump!`, a function
  passed; `~a` says nothing; `<-a` points the wrong way. `&+a` (2026-05-16) has a mark too many.

## Open

- **A grant through a pipe,** and anywhere else but a call's args.
- **`*Box` as shorthand for `Cell[Box]`** (the user's idea). `&Integer` is a read-only cell, but
  `&Box` a read-only actor, so a read-only cell of an actor has no spelling: `&Cell[Box]` would be
  one. Nothing needs it yet. Compare `Ref[C]`, rejected in `actor-pointers-2026-11-27.md`.
- **Whether handing out an actor by a reply needs a `+`** (below).
- **An actor made in the arg** (`f(Box(0, 0))`): proposed, no `+`, since nobody else holds it.
- **Actors kept in a List, a field or a cell:** what access they are read back with.
- **Enforcement on the wire.** The compiler checks the caller against the service's document. The
  service receives a plain address, so a read-only grant is a promise until the message or the
  receiving actor enforces it (`design-ref-params-in-service-documents`).
- **A read-only actor, `A = &{ … }`** (the user's idea): one where a writer is a compile error.
- **A read-only cell, `i &Integer = …`** (the user's idea), and published, `@count &Integer = 0`:
  read and subscribed to from outside, written only by its owner. Only a live `&Text` exists so far.
- **An overload of `Integer` against `&Integer` or `*Integer`.** Proposed: the call's mark picks, `f(n)`
  the value's clause, `f(&n)` the `&Integer` one, `f(+n)` the `*Integer` one.

### Open: a `+` on a reply

A reply crosses the border the other way. A new actor is harmless, since nobody else holds it. One the
function's scope goes on holding is not:

```brevity
savings = Account()                    \ the file holds it, and goes on using it

@open    = () -> Account()             \ a new one
@view    = () : &Account -> savings    \ read-only
@account = () : Account -> savings     \ writers and all: is the type enough?
```

A caller of `@account` in another file can then withdraw from the file's own savings.

- **A: the type says it.** `: Account` hands out the writers, `: &Account` doesn't. The function's
  author writes it, and a caller sees it in the document. Nothing existing needs a mark. But the type
  can be left out: `@account = () -> savings` gives write access with nothing on the line to show it.
- **B: `+` says it, as in an arg.** `-> +savings` replies `Account`; a bare `-> savings` replies
  `&Account`; `: Account -> savings` is a compile error, the type promising what isn't granted; a new
  actor needs no mark. One rule for both directions: write access never leaves a scope without a `+`.
  The cost: each function replying an actor it holds needs the mark to go on giving write access.

Leaning B, not decided. A service's own `document.body()` replies `body`, writers and all, either way.

## Where the code stands

- A cell's grant works as above, spelled `*`. For an actor it's the reverse: bare `fn!(a)` gives full
  access, and `fn!(*a)` is refused ("'a' is not a ref cell").
- A `z &A` param refuses the writers called on it, `(z as A).up!()` included. The access is lost by
  a bind or a pass: `y A = z`, then `y.up!()`, writes, and so does `g!(z)` to a `y A` param (js).
- `box Box = cell`, then `box <- 5`, reaches the `set`. Untyped, `box = cell`, it's refused.
- `(cell as Box) <- 5`, `&{ … }` and `i &Integer = 5` don't compile.
