# Function Overloads

LLM orientation: functions are ordered overloads. `=` creates the first clause;
`<<` appends later clauses.

## Basic Form

```brevity
@calc = (a Integer) -> result: a
@calc << (a Integer, b Integer) -> result: (a + b)
```

Lineal form:

```brevity
add
  =
  a Integer
  =
  return result: a

add <<
  =
  a Integer
  b Integer
  =
  result Integer = a + b
  return result: result
```

## Dispatch

- Clauses are tried in order.
- First matching clause wins.
- More specific clauses should appear before more general clauses.
- Optional args can make a clause match when the caller omits an arg.

## Matching a Value

A literal where a param goes is a value the clause matches, never a default. A call
takes the clause only when the arg equals it, or one of several joined by `|`; else
the next clause is tried. A named one binds its key as a local; a positional one binds
nothing (`value_params.test.js`).

```brevity
fact = (0) -> 1
fact << (n Integer) -> n * fact(n - 1)

describe = (x Integer, state: "done" | "closed") -> "#{x} #{state}!"
describe << (x Integer, state: Text) -> "#{x} #{state}"
```

A default is written with `=`: `(x Text = "done")`, `(status: Text = "done")`, or
`(status: = "done")`, its type the default's. An untyped param takes its default's type
when it can be inferred, a literal's or an expression's: `(a Integer, b = a + 1)`. A service's document shows a value param
as its type (`state: Text`). A class's params match no values.

## Redefinition Rules

This is valid:

```brevity
@calc = (a Integer) -> result: a
@calc << (a Integer, b Integer) -> result: (a + b)
```

This is a redefinition error:

```brevity
@calc = (a Integer) -> result: a
@calc = (a Integer, b Integer) -> result: (a + b)
```

`<<` requires a prior overload:

```brevity
@calc << (a Integer) -> result: a
```

is an error unless `@calc` already exists.

## Empty Overload

`Function()` creates an empty overload:

```brevity
fn = Function()
fn << (a Integer) -> a
```

Calling an empty overload is unhandled.

## LLM Rules

- Use `=` once per function name.
- Use `<<` for additional clauses.
- Keep overloads adjacent when possible.
- Make return shapes consistent unless the overload intentionally varies by
  message type.
