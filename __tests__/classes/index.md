# Actors with a `new`

LLM orientation: this directory covers actor construction — constructor headers and params, subclassing, the parent layer (`base`), optional args, accessors, actors as values, and remote actor surfaces. There is no `class` declaration; there are **actors**, and class is a relationship between them: `T = (…) -> *{ … }` declares the actor `T`, whose `new` builds others, and those are of class `T`. "Class" names only that relationship (notes/actors-not-classes-2026-11-18.md).

## Current Model

- An actor with a `new` defines the shape of the actors it builds.
- `T = () -> *{ ... }` declares one whose `new` takes no args.
- `T = (x Integer, label: Text) -> *{ ... }` accepts positional and named params.
- Params can have defaults: `x Integer = 0`, `label: Text = "hi"`.
- Constructor params are private unless published with `@name`, which adds an accessor.
- Subclasses use `Parent ^ (own params) -> *{ super(…) … }`: a constructor of its own takes its own params only, and `super` runs the parent's constructor at that line ([`super.test.js`](super.test.js)). Bare `super` passes the args as received, `super()` none, `super[A](…)` one of several parents. Never calling it builds no base, legal only when the subclass defines the parent's whole public interface. Several parents join with `^`; `D = C^` is a subclass with no changes, which takes its parent's params.
- `base::h()` / `base.a()` / `base[T]::h()` reach the parent layer ([`base.test.js`](base.test.js)).
- In a function, `super` is the parent layer's same function: `base::h(…)` in `h`, `base.h(…)` in `@h`; bare passes the args as received ([`super.test.js`](super.test.js)).
- `f << clause` on an inherited name adds to the parent's overload: the parent's clauses are tried first, then the subclass's; `super` in an added clause dispatches over the parent's clauses only ([`super.test.js`](super.test.js)).
- A subclass's own class block extends its parent's by delegation ([`delegation.test.js`](delegation.test.js), [`extend.test.js`](extend.test.js)): it registers with the parent block (`$extend`); a call for a function it doesn't define, `super` and `base::h()` run at the parent for it (`as`), late-bound through callbacks to its overrides and redeclared cells; `A.f()` runs as the parent; a cell it doesn't redeclare is the parent block's, read and written there (`~` ops), and forwarded for the class's actors.
- `class::base` is the running class's parent, late-bound: `class::base::h()`, `.f()`, `(…)` ([`super.test.js`](super.test.js)).
- An actor is a value: `k = T` holds its address, typed `Actor`, tagged `*` ([`actor_value.test.js`](actor_value.test.js)).
- Remote actors with a `new` come in through file-level DI (`use`) and are constructed with `Name(...)` as local ones are ([`dependency_injection.test.js`](dependency_injection.test.js)); see `../cam/remote_instance.md`.

## Canonical Examples

```brevity
Greeter = () -> *{
  @hello = () -> greeting: "hi"
}

Point = (x Integer, y Integer) -> *{
  @sum = () -> total: (x + y)
}

Child = Point ^ (x Integer, y Integer, label: Text) -> *{
  super(x, y)
  @label = () -> :label
}
```

In `T = ( ... ) -> *{ ... }`, the `( ... )` is the **class header** and the `{ ... }` the **constructor block**, where state cells, handlers and projections live. With no params it's `T = () -> *{ ... }`.

## Subclasses in detail

`^` composes: `Over = Box ^ *{ … }` has `Box` as its parent. A subclass and its parents are one actor, and a bare name means the bottom-most definition. `base` reaches the parent layer's own: `base::h()` its protected `h`, `base.get()` its public `@get`, `base[A]::h()` parent `A`'s when there are several. `base` is reserved, so it can't name a cell, local, param or `use` binding; it can still be a member (`@base`, `x.base`) or a key (`base: 10`).

A subclass with a constructor of its own takes its own params only, and builds its base with `super`: the parent's constructor runs at that line, with the args it passes. A base name read above the line is an error.

```brevity
Tagged = Box ^ (tag Text, value Integer) -> *{
  super(value * 2)      \ Box's constructor runs here
  @tag = () -> tag
}
Same = Box ^ (value Integer) -> *{ super }   \ the args as received
```

Bare `super` passes the constructor's args as received, `super()` none, and `super[A](…)` builds parent `A` when there are several. It's called once on every path, or on none: not in a loop, not twice, and not on only one branch of an `if`. A constructor that never calls it builds no base: the parent's state isn't there and its constructor doesn't run. That's legal only when the subclass defines the parent's whole public interface (each public function and cell, by name and arity), so it still stands in for the parent; it can't use the parent's other names, `super`, `base::` or `base.`. The parent's class block is still reachable. A subclass with no constructor of its own (`Box^`, `A ^ B`, `Box ^ *{ … }` with no `super`) takes its parents' params.

The parent's constructor body runs at the `super` line (first, for a subclass with no constructor of its own), and may reach the subclass through late-bound names. A path from it to a cell declared below that line is a compile error, followed through calls and overrides, and across parents: one parent's body can't reach, through the child, a cell of a parent built below it.

```brevity
T = () -> *{ got Integer = probe(); probe = () -> 0 }
U = T ^ (k Integer) -> *{
  super()
  marker Integer = k     \ error: T's body calls probe at the super line
  probe = () -> marker      \ fix: declare marker above super
}
```

In a function, `super` calls the parent layer's same function: in `h` it's `base::h(…)`, in `@h` `base.h(…)`, with the same arg rules. It dispatches over the parent's clauses, and the parent's code it runs still uses the subclass's overrides. In a lambda inside `h`, `super` is `h`'s.

```brevity
Over = Box ^ *{
  h = (n Integer) -> super * 10        \ Box's h with n
  @get = () -> super() + 1                \ Box's @get, with no args
}
```

With several parents, write `super[A](…)`. `super` can't be declared or set, and `super.x` / `super::x` aren't forms: those are `base.x` / `base::x`.

A class's members block (`C = (…) -> *{ … } ^ { members }`) is its class block. A subclass with a block of its own extends its parent's block by delegation: the two are separate actors, and the parent's functions aren't copied. As it's built, the block registers with the parent block (`$extend`, with the parent's names it overrides or redeclares). A call to it for a function it doesn't define runs at the parent, for it (`as`): late-bound, so the parent's code uses the block's overrides and the cells it redeclares, by calling back to it. A cell it doesn't redeclare is the parent block's one cell, read and written there; one it redeclares is its own. `super` in a block's function, and `base::h()`, run the parent block's same function for it; `base::count` is the parent block's own cell; `A.f()` named explicitly runs as the parent, with the parent's own names. An actor of the class reaches an inherited block cell through its own class's block, which forwards it.

`class::base` is the running class's parent (Ruby's `self.class.superclass`): in `T`'s code running for a `U`, it's `T`. `class::base::h()` reaches the parent's class-block `h`, `class::base.f()` its public `@f`, and `class::base(…)` builds a separate actor of the parent class. With several parents, write the parent's name. `class.base` is still a public member `@base`.

```brevity
A = () -> *{} ^ { count *Integer = 10; @f = () -> count }
B = A ^ { count *Integer = 20; @f = { x Integer = super + 1; return x } }   \ B.f() is 21
```

## Tested Areas

- Delimited class forms.
- File-level class params.
- Optional class args and defaults.
- Published params (`@name`) and their accessors.
- A constructor block's `return`: an early exit, never a value.
- Subclass constructors: `super` forwarding, its every-path rule, and method override.
- Protected/private function access across subclasses.
- Wrapped superclass actors.
- Constructor blocks run in text order: reading or writing a cell above its declaration, directly or through a call or a constructed class, is a compile error.
- A nested class whose construction reads a later cell of the class around it isn't waited for: its read is answered at that cell's line, and using the child above that line is a compile error.
- Class interface rendering for `extract()`.

## LLM Rules

- Keep class examples close to tested syntax.
- Use `@T = ...` only when the class should appear in the extracted public service interface.
- Do not treat class params as plain record fields; reads are message calls when accessed from another actor.

## Documents

- [Published Constructor Params](accessors.md)
- [File-Level Dependency Injection](../services/dependency_injection.md)
