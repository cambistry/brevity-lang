---
created: 2026-11-26
---
# Add the spelled-out constructor: `(p) -> actor { … }`

Design: `notes/constructor-star-prefix-2026-11-25.md`. Split from `constructor-star-leads`, which made `*(p) { … }` the constructor form.

Today: `(p) -> actor { … }` and `(p) { actor { … } }` are parse errors.

Expect: `(p) -> actor { … }` means what `*(p) { … }` does: a function that builds and returns a new actor on each call. Bound to a name it names a class, as an actor's `new` it attaches to that actor, and as a `^` layer it composes. It types and documents the same as the sugar.

Expect, for that:

- an actor literal as a value (after `->`, and as a body's returned value);
- the literal closing over the call's params, as an instance reads its constructor params;
- each evaluation building a new actor (unlike a singleton, built once with its enclosing actor).

Open (from the note): is a body that returns an actor literal on only some paths a constructor?

Decide: does this mean:

1) *{} should be a synonym for `actor {}`?
2) we should return to the () -> *{} form?
3) Is `i actor Integer = 0` a synonym for `i *Integer = 0`?

If so (none of the below is decided), the distinction between an inline actor and a constructor becomes simply: is it wrapped in a function?

x = *{ @y = ... } \ immediate actor
C = (args) -> *{ ... } \ constructor
C = {*{ ... }} \ zero-arg constructor

Which would mean that *{} is no longer shorthand, as it is today, for () -> *{}.

Subclass notation might not change much:

U = T ^ (a Text) -> *{ @a = a } ^ { @class_fn = {} } 

that is, an inline function is immediately run (in the middle of the expression) and instantiated (if it has any public or protected members)

Another interesting implication: any function that returns a type is an actorizable type itself?

`*Integer`, a cell type, could be expressed as *{ Integer }, where the * (or `actor`) says: run the function / make one now. A new instance of the type is created/allocated, and the cell is auto-provisioned with $get / $set.

This also suggests a mechanism to monkey-patch types:

i = *{
  @inc! = { self <- self + 1 } 
  Integer
} = 0
i.inc!
i == 1


Claude, on `^` layers under this reading: don't make "a zero-param function layer is run, and becomes an actor if it has `@`/protected members" the rule. It decides actor-ness from body contents (implicit acceptance), and `{ … }` is a zero-arg lambda everywhere else, so `^ { *{ … } }` is ambiguous: a singleton layer holding an unnamed literal, or a zero-arg constructor? Instead, explicit layers: `*{ … }` is the singleton layer (spawn now, as the head `actor { … }`), `(p) -> *{ … }` / `() -> *{ … }` a constructor layer, and a bare `{ … }` layer a parse error:

U = T ^ (a Text) -> *{ @a = a } ^ *{ @class_fn = {} }
