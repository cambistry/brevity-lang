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

The assignment is checked against the declared type, as `x Integer = 42` is. The name is
assigned before any read, on every path: in the block it's declared in, or as the last statement
of each branch of an `if` there. A read before it, or an assignment on only some paths, is a
compile error. A later assignment rebinds it, held to its type, as after `x Integer = 42`. At file
level the rule is the same.

```brevity
z Text
if (c) {
  z = "a"
} else {
  z = "b"
}
```

```brevity
term Point(x: Integer, y: Integer)

@f = () -> {
  p Point
  p = Point(x: 1, y: 2)
  return p.x
}
```

At file level the same: `x Integer`, then `x = 42`, is `x Integer = 42`.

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
