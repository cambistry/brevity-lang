# Destructuring

LLM orientation: this directory covers destructuring in handler params, local assignments, discard slots, and file-level dependency params.

## Handler Params

Named public params destructure incoming message payloads:

```brevity
@echo = (text: Text) -> :text
```

The incoming op payload carries `{ text: "abc" }`, and the handler binds `text`.

## Positional Destructure

```brevity
@sum = (
  ...args
) -->
  a, b = args
  return result: (a + b) as Integer
end @sum
```

Paren form is also tested:

```brevity
(a, b) = args
```

## Discard

Use `_` to ignore a positional slot:

```brevity
_, b = args
a, _, b = args
(a, _, b) = args
```

Multiple `_` entries create no bindings.

## Prefix and One Name

`...` ends a destructure and leaves the rest, positional and named:

```brevity
a, ... = args            \ the first positional, at any arity
```

One name takes a value's one positional value; named values beside it are left. A declared type's value is taken apart from its spread (`...p`); `(a) = p` is `a = p`, the whole value. Of a spread with more positional fields it is a compile error; of a tuple whose shape isn't known here (a rest param's), it fails where it runs:

```brevity
(a) = ...One(7)          \ 7
(a) = ...Point(1, 2)     \ compile error: write `a, ... = ...p` or `a, _ = ...p` for the first
```

## File-Level Dependency Destructure

`use` can destructure public members from a remote service:

```brevity
use :Point = "./geometry"

@go = () -->
  p = Point(1, 2)
  return :p
end @go
```

Multiple members:

```brevity
use :Element, :div, :p = "./dom"
```

Aliased member:

```brevity
use create: fn = "./service"
```

Aliased with type annotation:

```brevity
use CONFIG: cfg Text = "./service"
```

## File-Level Value Destructure

A destructure at the top of a file binds each name as a cell, as `a = f()` does: the value is taken apart once, as the actor is made.

```brevity
f = (k Integer) -> { return k, n: k + 1 }
a Integer, n: Integer = f(1)
[x Integer, y Integer] = [10, 20]
@sum = { a + n + x + y }
```

## Type Patterns

A type pattern, `Point(x, y)`, opens a value of that type in a param, on a bind's left, or in a lambda's param; see [Types](../types/index.md#current-syntax) for the full set of forms. An actor opens the same way, by its named keys only, `(c Counter(:get, :limit))`; a positional name there is a compile error ([`type_patterns.test.js`](type_patterns.test.js)):

```brevity
term Point(Integer, Integer) {
  @x = Point(x, _) -> x
}
sum = (Point(x, y)) -> x + y
@flip = (a Integer, b Integer) -> {
  Point(x, y) = Point(a, b)
  return Point(y, x)
}
```

## Interface Requirement

Destructured dependencies need a remote service document at compile time unless the interface is claimed inline (`use :greet = "./greeter" as { … }`); without either it is a compile error (`has no type`). Tests pass service documents through `compileSource(..., { remotes: [{ path, service }] })`.

## LLM Rules

- Use `:name` to destructure a same-named public member from a dependency.
- Use `Remote: local` shape for aliases.
- Use `_` only for positional discard.
- Keep destructured dependency examples paired with a manifest or inline explanation that an interface is required.
