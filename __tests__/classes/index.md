# Actors with a `new`

LLM orientation: this directory covers actor construction — constructor headers and params, subclassing, the parent layer (`base`), optional args, accessors, actors as values, and remote actor surfaces. There is no `class` declaration; there are **actors**, and class is a relationship between them: `T = (…) -> *{ … }` declares the actor `T`, whose `new` builds others, and those are of class `T`. "Class" names only that relationship (notes/actors-not-classes-2026-11-18.md).

## Current Model

- An actor with a `new` defines the shape of the actors it builds.
- `T = () -> *{ ... }` declares one whose `new` takes no args.
- `S = *{ ... }` (or `actor { ... }`) is a singleton: one actor, made where it's bound. It isn't a function, so `S()` is a compile error ([`constructor_function.front.test.js`](../front/classes/constructor_function.front.test.js)).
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

## Test Files

Also tested here, each file by its first `describe`:

- [`accessors.test.js`](accessors.test.js): published params — compilation
- [`actor.test.js`](actor.test.js): actors
- [`actor_leaves.test.js`](actor_leaves.test.js): an actor of a file class leaves the file
- [`at_names.test.js`](at_names.test.js): a, @a and #a are different names — at runtime
- [`cell_params.test.js`](cell_params.test.js): a class subscribes to a cell passed to it
- [`cell_with_no_first_value.test.js`](cell_with_no_first_value.test.js): a class's cell with no first value
- [`class_function_in_field.test.js`](class_function_in_field.test.js): a class's function held in a field and called
- [`class_function_locals_beside_file_bindings.test.js`](class_function_locals_beside_file_bindings.test.js): a class function's locals beside a file binding of the name
- [`class_qualified.test.js`](class_qualified.test.js): class and :: — nested and trailing
- [`class_scope.test.js`](class_scope.test.js): class scope — a public member through the class, nested
- [`class_singleton.test.js`](class_singleton.test.js): nested class members
- [`construction_order.test.js`](construction_order.test.js): construction order across layers — the cell above the line
- [`constructor_block.test.js`](constructor_block.test.js): a self-call in a constructor block — validation
- [`constructor_return.test.js`](constructor_return.test.js): return in a class constructor block
- [`delimited_form.test.js`](delimited_form.test.js): constructor delimited form — compilation
- [`enclosing_reads.test.js`](enclosing_reads.test.js): a class reads the actors it is declared in
- [`ephemeral_process.test.js`](ephemeral_process.test.js): ephemeral process actors
- [`extend_remote.test.js`](extend_remote.test.js): the child of a parent block in another file
- [`extension_doc.test.js`](extension_doc.test.js): the extension section
- [`file_params.test.js`](file_params.test.js): file scalar params — compilation
- [`flattened.test.js`](flattened.test.js): a flattened class behaves as its instance
- [`function_names_apart.test.js`](function_names_apart.test.js): a class's function names are its own
- [`init_order.test.js`](init_order.test.js): a read before its declaration — validation
- [`instance_cell_reads.test.js`](instance_cell_reads.test.js): an instance's public cell, read through a reference
- [`instance_lists.test.js`](instance_lists.test.js): a List mapped from instance calls in a class
- [`instance_reactive_reads.test.js`](instance_reactive_reads.test.js): a subscribed function's reads through held instances
- [`instance_remote_reactive_reads.test.js`](instance_remote_reactive_reads.test.js): a subscription through an instance's read of another actor
- [`instance_replies.test.js`](instance_replies.test.js): an instance's List reply, put in a reply's field
- [`instance_subscriptions.test.js`](instance_subscriptions.test.js): reactive reads through several instances of one class
- [`instance_waits.test.js`](instance_waits.test.js): an instance waiting on another actor
- [`instances.test.js`](instances.test.js): class instances — independent state
- [`lambda_to_outer_function.test.js`](lambda_to_outer_function.test.js): a class's lambda given to its file's function
- [`layers_remote.test.js`](layers_remote.test.js): the child of a parent class in another file
- [`layers_remote_block.test.js`](layers_remote_block.test.js): the child of a parent class with a block, in another file
- [`lexical_scope.test.js`](lexical_scope.test.js): the file actor contains it — a function-local function
- [`lineal_form.test.js`](lineal_form.test.js): lineal class grammar — accepted forms
- [`local_and_remote.test.js`](local_and_remote.test.js): a parent here, and in another file
- [`member_actor_calls.test.js`](member_actor_calls.test.js): a call through an actor's member
- [`outer_reads.test.js`](outer_reads.test.js): a class reads its file's cells
- [`outer_writes.test.js`](outer_writes.test.js): a class writes its enclosing actor's cells
- [`overload.test.js`](overload.test.js): constructor overload — compilation
- [`packed_replies.test.js`](packed_replies.test.js): a function whose value is a call on an actor
- [`param_capabilities.test.js`](param_capabilities.test.js): class params — file-level *Integer write-cap
- [`param_value_bind.test.js`](param_value_bind.test.js): class params — a typed bind of a *Geo::Point header param
- [`pointer_cells.test.js`](pointer_cells.test.js): a pointer — repointed, called, set and granted
- [`public_class.test.js`](public_class.test.js): public class in its own file
- [`public_class_across_files.test.js`](public_class_across_files.test.js): caller side
- [`receiver_class.test.js`](receiver_class.test.js): a call on a receiver, by its class
- [`receiver_union_members.test.js`](receiver_union_members.test.js): a member of a receiver of a union of classes, or of a class or null
- [`remote_class_in_lambda.test.js`](remote_class_in_lambda.test.js): a remote class made in a lambda
- [`return_actor_call.test.js`](return_actor_call.test.js): returning an actor call — runtime
- [`singleton.test.js`](singleton.test.js): inline singletons
- [`subclass_consumption.test.js`](subclass_consumption.test.js): subclass consumption — happy path
- [`subclass_in_a_typed_local.test.js`](subclass_in_a_typed_local.test.js): a subclass instance in a typed local
- [`subclass_runtime.test.js`](subclass_runtime.test.js): subclass runtime — inherited method on subclass value
- [`subclasses.test.js`](subclasses.test.js): subclasses — positional args through super — compilation
- [`void_return.test.js`](void_return.test.js): class — trailing () in constructor block is ignored
- [`wrapped.test.js`](wrapped.test.js): wrapped child — positional * syntax — compilation

## LLM Rules

- Keep class examples close to tested syntax.
- Use `@T = ...` only when the class should appear in the extracted public service interface.
- Do not treat class params as plain record fields; reads are message calls when accessed from another actor.

## Documents

- [Published Constructor Params](accessors.md)
- [File-Level Dependency Injection](../services/dependency_injection.md)
