# Operators

LLM orientation: this directory covers local assignment, parallel assignment, ref update, actor set/update dispatch, semicolon sequencing, and prepend/list operators.

## Assignment

Typed binding:

```brevity
x Integer = 42
```

Separate declaration and assignment, checked as `x Integer = 42` is: assigned before any read, on
every path (in an `if`, as each branch's last statement; see [Values](../values/index.md#locals)).
A later assignment rebinds it, held to its type:

```brevity
x Integer
x = 42
```

An assignment used as the last statement in a block evaluates to the assigned value in tested cases.

## Parallel Assignment

```brevity
@go = {
  a, b = 1, 2
  :x, :y = x: 5, y: 7
  return a
}
```

Use positional destructuring for positional structures and `:name` for named fields.

## Ref Update

```brevity
count *Integer = 0
count <- count + 1
```

See [Ref Cells](ref.md) for full ref-cell behavior.

## Waiting for a write

Writing a cell sends a message to the actor that owns it. By default the write is one-way: it's sent, and the next line runs without waiting for it to land. To wait, double the arrow's last character.

| You write | Sends | Waits for the write to land? |
|---|---|---|
| `c <- v` | `$set.` | no |
| `c <-- v` | `$set` | yes; its value is the cell's address (`:c`, typed `*Integer`) |
| `a <| args` | `$update.` | no |
| `a <|| args` | `$update` | yes |

On an actor's own cells the two forms come to the same thing. The difference shows on a cell another actor owns: here, the file's `total`, written from inside `W`.

```brevity
total *Integer = 0

@W = () -> *{
  @send! = (n Integer) -> { total <- n }       \ sends, and goes on
  @waits! = (n Integer) -> { total <-- n }     \ goes on once total is n
}
```

A write also waits whenever its value is used:

- bound to a name: `_ = total <- n`
- as the tail of a function with a declared type, which replies the value read after the write lands
- in parens as the last line of such a function

```brevity
total *Integer = 0

@add! = (n Integer) : Integer -> total <- total + n   \ waits; replies the new total
@note! = (n Integer) -> { total <- n }                 \ one-way; replies self
@double! = (n Integer) : Integer -> {
  m Integer = n * 2
  (total <- m)                                         \ waits; replies m
}
```

Two compile errors follow from this. A write in parens anywhere but a body's last line is a value nothing uses: write `c <- …` to send it, or `c <-- …` to wait. And in a `!` function with no declared type, which returns self, a last line `(c <- …)` would be thrown away: declare the type, `(…) : T`, to reply it.

See [`write_waits.test.js`](write_waits.test.js).

## Actor Set

`<-` can also dispatch to an actor's `set` handler:

```brevity
Box = (seed Integer) -> *{
  value *Integer = seed

  set = (n Integer) -> { value <- n }

  @get = () -> value: value
}

@go! = {
  b = Box(0)
  b <- 42
  :value Integer = b.get()
  return :value
}
```

The same operator updates scalar refs and sends set messages to actor-like values, depending on the receiver.

## Actor Update

`<|` dispatches to an actor's `update` handler:

```brevity
Person = () -> *{
  name *Text = "anonymous"
  update = (name: n Text) -> name <- n
  @get = () -> name: name
}

@go = {
  p = *Person()
  p <| name: "Somebody"
  :name Text = p.get()
  return :name
}
```

## Boolean

`and`, `or` and `not` short-circuit and bind loosest of all but `|>`: `not a == b` is `not (a == b)`, and `and` binds tighter than `or`. A prefix `!` negates as `not` does, binding to its operand alone: `!a == b` is `(!a) == b`; `if (!t) { return … }` guards a null as `if (not t)` does. A `!` ending a name (`bump!`) is the name's ([`boolean.test.js`](boolean.test.js)).

## Pipe

`v |> f(a)` is `f(v, a)`, and a bare callee takes the value alone. Several values on the left are spread: `two() |> f` is `f(...two())`. A term or one value is placed whole ([`pipe.test.js`](pipe.test.js), [`several_values_spread.test.js`](../core_types/several_values_spread.test.js); notes/several-values-take-the-spread-2026-12-28.md).

## Test Files

Also tested here, each file by its first `describe`:

- [`assignment.test.js`](assignment.test.js): assignment
- [`call_arithmetic.test.js`](call_arithmetic.test.js): arithmetic on untyped call results
- [`equality.test.js`](equality.test.js): == and != on tuples
- [`file_level_rebind.test.js`](file_level_rebind.test.js): a value bound again at file level
- [`own_published_cell.test.js`](own_published_cell.test.js): @a <- v
- [`parallel_assignment.test.js`](parallel_assignment.test.js): parallel assignment
- [`parallel_cells.test.js`](parallel_cells.test.js): parallel assignment declaring cells
- [`pipe.test.js`](pipe.test.js): |> — runtime
- [`prepend.test.js`](prepend.test.js): >> single-value prepend
- [`ref.test.js`](ref.test.js): ref — compiles
- [`semicolon.test.js`](semicolon.test.js): semicolon — statement separator
- [`set.test.js`](set.test.js): set operation
- [`subscripts_inline.test.js`](subscripts_inline.test.js): a subscript on each kind of receiver
- [`unary_minus.test.js`](unary_minus.test.js): unary minus
- [`update.test.js`](update.test.js): update operator (<|)

## LLM Rules

- Use `=` for binding.
- Use `<-` for ref mutation or actor `set`.
- Use `<|` for actor `update`.
- Keep actor `set`/`update` handlers silent unless the tests for the case show a replying form.

## Brackets

`x[k]` reads an entry by its key, which is any expression ([brackets.test.js](brackets.test.js), [actor_entries.test.js](actor_entries.test.js); notes/bracket-access-2026-11-30.md).

A List's entry is its element at an Integer index from 0. Out of range, it reads `null`:

```brevity
xs *List[Integer] = [10, 20, 30]
@at = (i Integer) -> { x Integer | null = xs[i]; return x }
```

A type declares its `@[key]` in its block, public as an actor's is; a bare `[` there is a destructure. The key goes in the brackets, and the type's value in the parens. `set @[key]` puts an entry, and `c[k] <- v` on a cell writes through it. A chain through an entry follows the view-chain rules (`c[k].label`, `c[k].status <- s`). A second key type is one more clause, with `<<`:

```brevity
term Bag(List[Text]) {
  @[i Integer] = (b Bag) -> {
    xs List[Text] = ...b
    x Text | null = xs[i]
    x
  }
  @[name Text] << (b Bag) -> "#{name}?"
  set @[i Integer] = (b Bag, v Text) -> {
    xs List[Text] = ...b
    Bag(List.concat(List.take(xs, i), [v], List.from(xs, i + 1)))
  }
}
```

A type with no `@[key]` has no subscript (its `as List[…]` isn't read through), and one with no `set @[key]` is read-only.

An actor answers at its entries' addresses, `c:[k]`. `@[key Text] = { … }` answers `$get` and `set @[key Text] = (v V) -> { … }` answers `$set`. An actor's entries are public: inside, it reads its own as `self[k]` and writes one as `self[k] <- v`. The token is the key in brackets, so the key is Text, and a key holding a colon is quoted (`:'[a:b]'`). From the actor that made it, `c[k]` reads an entry and `c[k] <- v` writes one. On an actor reached by its address (a value typed `Actor` or as an actor's class), `a[k]` sends `$get` to `…:[k]` and `a[k] <- v` sends `$set.` there, one-way; `a[k] <-- v` sends `$set` and waits for its reply, the entry's address ([entry_address.test.js](../cam/entry_address.test.js), [write_waits.test.js](write_waits.test.js)).

`$sub` at an entry's address, or `sub c[k], fn` from the actor that made `c`, takes the entry now, and again each time the actor's `set @[key]` runs for that key. A change by any other path sends nothing ([actor_entry_subscriptions.test.js](actor_entry_subscriptions.test.js)). A function can't subscribe to an entry of its param, as it can't to the param. An entry is granted to a ref param by its address: `f(*c[k])` for writes, `f(&c[k])` for reads, to a function of this file or another ([actor_entries.test.js](actor_entries.test.js)).
