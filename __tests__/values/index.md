# Values

LLM orientation: this directory covers local bindings (typed, inferred from their value, and a
name being a local or a cell in one block, not both), public constants, and values keeping
their kind through an `Anything` param.

## Locals

Typed local:

```brevity
x Integer = 42
```

Typed declaration, then assignment:

```brevity
x Integer
x = 42 as Integer
```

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
