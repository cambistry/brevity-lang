---
created: 2026-12-18
---
# A rebind of another type is refused everywhere

The user (2026-12-18, reviewing `a-rebound-actor-name-is-an-internal-error`): a rebind cannot
change type, and that is enforced universally (notes/every-name-is-typed-2026-12-08.md: "A rebind
keeps its name's type; a value of another type needs a new name").

`main` (2bfac507) refuses it for values: Integer to Text, to Decimal, a tuple's shape, a
destructure's slot, a param, in a body, a lambda, a class's function, a private function
("Cannot bind 'x' to a value that is Text: a rebind keeps the name's type, Integer. Bind a new
name"). These compile on js, erlang and rust, each a change of type:

```brevity
term P(Integer)
term Q(Integer)
f = (x Integer) -> x
g = (x Text) -> x
@terms = {
  p = P(1)
  p = Q(2)
  return p
}
@termTyped = {
  p P = P(1)
  p = Q(2)
  return p
}
@termToValue = {
  p P = P(1)
  p = (1)
  return p
}
@lists = {
  xs = [1]
  xs = ["a"]
  return xs
}
@functions = {
  k = &f
  k = &g
  return 1
}
```

And an actor name changing class (`c = Counter(3)`, then `c = Other(4)`): an internal error on
`main`; the actor case is `a-rebound-actor-name-is-an-internal-error`'s (sent back to refuse it).

Also seen: a file-level name bound twice (`xs = [1]`, later `xs = ["a"]`) is
"internal: 'xs' was bound with no type".

## Want

- One check, wherever a name is bound again: its value's type is the name's type (a member of
  it, where the name's type is a union or nullable), else refused in the words above. Every
  kind: terms, Lists by element, functions by signature, actors by class, tuples by shape.
- Compile-error tests for each kind above, one source per case; a same-type rebind of each
  still compiling and replying, every target.
- At file level, as in a body (a file is an actor scope, the user 2026-12-18): a same-type
  rebind works (`xs = [1]`, later `xs = [2]`; a handler sees `[2]`), and only a change of type
  (`xs = ["a"]`) is refused by that check, not an internal error.

## Note from review (2026-12-18, `a-rebound-actor-name-is-an-internal-error`)

- "A member of it" covers a subclass: an instance of a subclass is a value of its parent class's
  type (`c Counter = Counter(3)`, then `c = Sub(4, 5)`, is a same-type rebind); a parent's instance
  isn't a subclass's.
- A value rebound to an actor compiles on `main` and on that branch, every target:
  `c = 5`, then `c = Counter(3)`. One of this ticket's cases.
- A file-level actor rebind (`c = Counter(3)`, then `c = Counter(4)`) is still the internal error
  after that branch.
