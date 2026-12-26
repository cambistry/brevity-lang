# Function Overloads

LLM orientation: functions are ordered overloads. `=` creates the first clause; `<<` appends later clauses.

## Basic Form

```brevity
@calc = (a Integer) -> result: a
@calc << (a Integer, b Integer) -> result: (a + b)
```

Lineal form:

```brevity
add = (a Integer) -->
  return result: a
end add

add << (
  a Integer
  b Integer
) -->
  result Integer = a + b
  return result: result
end add
```

## Dispatch

- Clauses are tried in order.
- First matching clause wins.
- More specific clauses should appear before more general clauses.
- Optional args can make a clause match when the caller omits an arg.

## Matching a Value

A literal where a param goes is a value the clause matches, never a default. A call takes the clause only when the arg equals it, or one of several joined by `|`; else the next clause is tried. A named one binds its key as a local; a positional one binds nothing ([`value_params.test.js`](value_params.test.js)).

```brevity
fact = (0) -> 1
fact << (n Integer) -> n * fact(n - 1)

describe = (x Integer, state: "done" | "closed") -> "#{x} #{state}!"
describe << (x Integer, state: Text) -> "#{x} #{state}"
```

A default is written with `=`: `(x Text = "done")`, `(status: Text = "done")`, or `(status: = "done")`, its type the default's. An untyped param takes its default's type when it can be inferred, a literal's or an expression's: `(a Integer, b = a + 1)`. A service's document shows a value param as its type (`state: Text`). A class's params match no values.

## Declining: `return unhandled`

A clause can decline the call with `return unhandled`: the clauses after it are tried, of any shape that takes the args, and when none does the call is unhandled ([`return_unhandled.test.js`](return_unhandled.test.js)). It comes before anything the clause does: a write, a send or a `!` call before it is an error. Which later clauses take the args is known from their types; a later clause that takes some of the declining one's types but not all is an error. In an overload written in parens, it goes on to the clauses after it.

```brevity
size = (n Integer) -> {
  if n < 0 { return unhandled }
  "counted"
}
size << (n Integer | Text) -> "other"
```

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

## An Overload in Parens

A paren group whose entries are clauses, `head -> value`, is an overload: one clause per line, or comma-separated on one line ([`clause_lists.test.js`](clause_lists.test.js)). A head is a literal (or a union of them), a name, typed params, or a condition in parens. Several bare heads (`0, y -> y`) only as a whole line; on one line, `((0, y Integer) -> y, else -> 0)`. A group of one function is that function.

Each clause is a function of its own profile, so one group's clauses take different numbers and types of args, as clauses added with `<<` do. `else` takes any args, of any number, or none, and comes last. An overload holds only functions: a value among its entries makes the group a tuple, `((x Integer) -> "success", "failure")`, and beside a pattern it's an error. A condition head stands for the args, so with one, every clause takes the same number. A group is named where it's bound, in a function's body too, and reads that function's names.

```brevity
v Integer = key |> (
  "enter" | "esc" -> 1
  (t > 5) -> 3
  else -> 4
)

f = (
  0 -> "zero"
  (s Text) -> "text"
  (a Integer, b Integer) -> "two"
  () -> "none"
  else -> "other"
)
```

### As a value

`&f` is the overload as a value: its type is its clauses' profiles in order, `((Integer) -> (Text), (Text) -> (Integer))`, and so is its tag. A call through it takes the first clause its args fit, typed as that clause replies; given a union or `Anything`, the replies of each clause one of its values may reach. It's passed for a function type where one of its clauses takes that type's args and gives what it gives (`overload_values.test.js`). Bound to a name with a declared function type, a group must have a clause that takes and gives that type: `f (Integer) -> (Text) = ((n Integer) -> n, (s Text) -> s)` is a compile error, since no clause takes an Integer and gives a Text.

A tuple of functions, called, tries its slots in order, each slot's clauses in theirs; taken apart, it's its slots:

```brevity
h = (&f, &g, (b Boolean) -> n)
h(1)            \ the first slot whose clauses take it
a, b, c = h     \ the functions themselves
```

`[ … ]` is always a List: a List of functions is data, and calling it is an error.

## Empty Overload

`()` is the empty tuple, which is the empty overload; `Function()` is the same:

```brevity
fn = ()
fn << (a Integer) -> a
shape (Integer) -> (Text) = ()
```

A call no clause takes is unhandled where it comes from outside: a public empty overload, `@f = ()`, answers every call `unhandled`. Inside a function, the call fails, as a call of any overload that no clause takes does. A call by name of an empty overload that no clause is ever added to is a compile error. `() |> fn` is `fn(())`, which is `fn()`: the empty tuple alone in a call's parens is its args.

## LLM Rules

- Use `=` once per function name.
- Use `<<` for additional clauses.
- Keep overloads adjacent when possible.
- Make return shapes consistent unless the overload intentionally varies by message type.
