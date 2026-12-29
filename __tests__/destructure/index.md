# Destructuring

LLM orientation: this directory covers destructuring in handler params, local assignments, discard slots, and file-level dependency params.

## Handler Params

Named public params destructure incoming message payloads:

```brevity
@echo = (text: Text) -> :text
```

The incoming op payload carries `{ text: "abc" }`, and the handler binds `text`.

## Positional Destructure

A call that replies several values is taken apart where it's bound. Names take its positional values in order, and `:name` a named value by its name; named values no one asks for are left ([`positional_count.test.js`](positional_count.test.js), [`destructure.test.js`](destructure.test.js)):

```brevity
two = () -> { return 1, 2, extra: 3 }

@go = {
  a, b = two()                 \ 1 and 2; extra is left
  c, d, :extra = two()         \ a named value by its name
  (e, f) = two()               \ parens are the same
  g Integer, h Integer = 4, 5  \ values written out, typed
  return a + b + c + d + extra + e + f + g + h
}
```

A bind takes one value. `a = two()`, or `s = 1, 2`, is a compile error that says to take them apart (`a, b = …`), and so is a destructure with more names than positional values.

## Discard and Prefix

`_` skips a positional value and binds nothing. `...` ends a destructure and leaves the rest, positional and named ([`discard.test.js`](discard.test.js)):

```brevity
three = () -> { return 1, 2, 3 }

@go = {
  _, b, _ = three()       \ 2
  first, ... = three()    \ 1, at any arity
  return b + first
}
```

## One Name

One name in parens takes a value's one positional value, and named values beside it are left: `(n) = own()`, for `own` replying `7, label: "own"`. A declared type's value is taken apart from its spread (`...p`); without the spread, `(a) = p` is `a = p`, the whole value. Of a spread with more positional fields it is a compile error:

```brevity
(a) = ...One(7)          \ 7
(a) = ...Point(1, 2)     \ compile error: write `a, ... = ...p` or `a, _ = ...p` for the first
```

## Holding a Tuple

To keep several values together, hold them with a spread on the left: `...t = …`. That is the only way a name holds a tuple. Take it apart later as a reply is taken apart (`a, :k = t`). Several values go into another tuple only by `...`: a reply (`return ...t`, a tail, a lambda's body), a call's args (`f(...t)`, `f(...two())`), a destructure's source (`a, ...rest = ...t, z: 3`, a name written later winning). Standing there unspread, they are refused. `...v` of a term gives its fields, and of any other one value, the value itself. The pipe spreads several values and places one whole: `two() |> f` is `f(...two())` ([`several_values_spread.test.js`](../core_types/several_values_spread.test.js); notes/several-values-take-the-spread-2026-12-28.md):

```brevity
two = () -> { return 1, 2, k: "a" }
sum = (a Integer, b Integer, k: Text) -> a + b

@go = {
  ...t = two()             \ the whole tuple, held
  a, b, :k = t             \ taken apart later
  return sum(...t)         \ spread into the args: sum(1, 2, k: "a")
}
```

A conditional's spread goes outside it, `return ...if (c) a() else b()`; a branch's own `...` is refused. A List's element is one value: `[t]` of a tuple of several values, or of none, is refused.

A held tuple's slots can also be read as `t[0]` and `t.k` ([`tuple_held_reads.test.js`](../core_types/tuple_held_reads.test.js)). Those reads are to be retired in favour of the destructure (notes/a-tuple-is-destructured-only-2026-12-24.md).

## From an `if`

A destructure of an `if` whose branches are calls takes apart the branch's whole reply, each call made once ([`if_sources.test.js`](if_sources.test.js)):

```brevity
pair = () -> { return 1, 2 }
other = () -> { return 3, 4 }

@go = (m Integer) -> {
  x, y = if (m == 0) pair() else other()
  return x * 10 + y
}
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

## Test Files

Also tested here, each file by its first `describe`:

- [`core_functions.test.js`](core_functions.test.js): a core type's functions, destructured
- [`file_level.test.js`](file_level.test.js): a destructure at file level
- [`held_instance_calls.test.js`](held_instance_calls.test.js): a destructure of a call on an instance a cell holds
- [`in_a_list_function_s_lambda.test.js`](in_a_list_function_s_lambda.test.js): a destructure in a List function's lambda
- [`list_sources.test.js`](list_sources.test.js): a List's destructure, of each source
- [`lone_names.test.js`](lone_names.test.js): destructure — key: X resolves by scope
- [`named_returns.test.js`](named_returns.test.js): named destructure — accepted
- [`object_values.test.js`](object_values.test.js): a tuple held at file level, destructured
- [`params.test.js`](params.test.js): destructure params — single function
- [`remote_call_binds.test.js`](remote_call_binds.test.js): remote actor (constructor-block construction)
- [`slot_types.test.js`](slot_types.test.js): a destructure's names take their slots' types
- [`typed_items.test.js`](typed_items.test.js): typed items whose values fit

## LLM Rules

- Use `:name` to destructure a same-named public member from a dependency.
- Use `Remote: local` shape for aliases.
- Use `_` only for positional discard.
- Keep destructured dependency examples paired with a manifest or inline explanation that an interface is required.
