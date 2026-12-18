# Values

LLM orientation: this directory covers local bindings (typed, inferred from their value, and a name being a local or a cell in one block, not both), public constants, and values keeping their kind through an `Anything` param.

## Locals

Typed local:

```brevity
x Integer = 42
```

Typed declaration, then assignment:

```brevity
x Integer
x = 42
```

A local can be declared first and assigned later: declare it, assign it, then use it, in that order, in one block. The assignment takes the declared type, as `p Point = …` would. It can't be made inside an `if` (a compile error), and a file-level name can't be split.

```brevity
term Point(x: Integer, y: Integer)

@f = () -> {
  p Point
  p = Point(x: 1, y: 2)
  return p.x
}
```

The compiler doesn't hold a split declaration to this yet: a read before the assignment, a second assignment, or a value of the wrong type compiles (ticket `a-split-declaration-skips-its-type-and-order-checks`, queued).

Type-constructor form (produces a value):

```brevity
x = Integer(123)
```

Locals can be read from child scopes:

```brevity
@go = () -->
  offset Integer = 100
  fn = (x Integer) -> offset + x
  result Integer = fn(10)
  return :result
end @go
```

## Public Constants

Public constants use `@name = value` and are read by sending the public op:

```brevity
@magic = "magic_string"
@answer = 42
@yes = true
@xs = [1, 2, 3]
```

A public constant behaves like a getter. It is not a public setter.

## Compile-Time Rules

- Setting a public constant is rejected.
- Defining the same public constant twice is rejected.
- Defining a public constant and public handler with the same name is rejected.

## LLM Rules

- Use plain locals for intermediate values.
- Use `*Type` cells for actor state that changes over time.
- Use public constants for stable public values.
- Do not model mutable public state as a constant.
