# Function Returns

LLM orientation: use this for return shapes in handlers, lambdas, and private functions. Prefer explicit named returns in generated examples.

## Implicit Tail Return

The final expression in a block can be the return value:

```brevity
fn = (a Integer) -> { a + 1 }
```

With intermediate work:

```brevity
@go = {
  fn = (a Integer) -> {
    x = a * 2
    x + 1
  }
  return result: fn(4)
}
```

## Explicit Return

Single positional:

```brevity
fn = (a Integer) -> { return a }
```

Multiple positional:

```brevity
fn = (a Integer, b Integer) -> { return a, b }
```

Named return:

```brevity
f = (a Integer) -> { return :a }
g = (a Integer) -> { return result: a }
```

Paren forms are also tested:

```brevity
f = (a Integer) -> { return (a) }
g = (a Integer, b Integer) -> { return (:a, :b) }
h = (a Integer) -> { return (result: a + 1) }
```

## Early Return

Statements after `return` in the same block are not evaluated:

```brevity
@go = {
  fn = (a Integer) -> {
    return a
    a + 999
  }
  return result: fn(5)
}
```

## Arity

Assigning a multi-positional return into a single plain binding is a compile error (`'fn()' replies Integer, Integer, and this takes one value`). Destructure multi-value returns:

```brevity
@go = {
  fn = (a Integer, b Integer) -> { return a, b }
  x, y = fn(3, 4)
  return :x, :y
}
```

## LLM Rules

- Prefer `return :name` or `return field: expr`.
- Use destructuring for multi-value returns.
- Use `as Type` when the result type should be stable.
- Name silent functions with a glued `.` (type `() => .`); see [Silent Functions](silent.md).
