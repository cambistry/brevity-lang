# Keywords

LLM orientation: this directory covers language-level control and data-flow forms. The tests are broader than the markdown docs, so use this index as a map before generating keyword examples.

## Tested Keywords / Forms

- `catch`: labeled non-local exits, value-carrying exits, nested labels, block labels, and compile errors for label misuse.
- `if`: conditional expressions and blocks.
- `over`: list mapping.
- `reduce`: list folding.
- `repeat while` / `repeat until`: loop forms.
- `as`, two uses:
  - An actor's typed projections. `as Integer = () -> 1` in an actor's body lets it stand in where an `Integer` is wanted: `n Integer = One()` ([`self_as.test.js`](self_as.test.js); see [`as` clauses](self_as.md)).
  - `x as T` reads `x` as a `T`, wherever a value goes: a call's arg (`f(x as T)`), a cell write's value (`c <- v as Text`), a subscript's key (`xs[v as Integer]`) and an operand in a loop's condition ([`as_in_args.test.js`](as_in_args.test.js), [`as_in_writes_keys_and_conditions.test.js`](as_in_writes_keys_and_conditions.test.js)).
- `size`: size queries.
- `subscribe`: subscription behavior; `sub...` ([`subscribe_quiet.test.js`](subscribe_quiet.test.js)): the first reply is the first change.
- reactive reads: while a function answers a `$sub`, each read it makes goes out as a `$sub` ([`reactive_reads.test.js`](reactive_reads.test.js)).
- `once`: `once(expr)` and a function declared `-> once { … }` read as they are, whoever asked: a cell read only there isn't followed, and a read goes out plain. A `$sub` or `$sub.` to a `-> once` function is unhandled ([`once.test.js`](once.test.js)).

```brevity
@scaled = { total * once(rate) }          \ follows total; takes rate as it is
@fixed = (k Integer) -> once {            \ a $sub to it is unhandled
  v Integer = Svc.s.add(k, by: rate)
  return v
}
```

## Conditions

A condition (`if`, `repeat while`, each operand of `and`, `or`, `not`) takes a `Boolean`, its truth, or a value that may be null of another type, a presence test that narrows the name. A `Boolean?` is refused, since null and false would read alike: say which is meant. `and`, `or` and `not` give a `Boolean`.

```brevity
b = List.first(boxes)            \ b Box?
if (b) { return b.who() }        \ present: b is a Box inside
f = List.at(flags, i)            \ f Boolean?
if (f == true) { … }             \ or 'f ?? false', or 'f != null'
```

A call through a value that may be null is a compile error until a condition has ruled null out: `'b' may be null, so a call through it is guarded: 'if (b) { … }'`. An `if` that doesn't exit narrows nothing after it ([`null_guards.front.test.js`](../front/types/null_guards.front.test.js)).

See [notes/boolean-conditions-2026-12-15.md](../../notes/boolean-conditions-2026-12-15.md).

## Test Files

Also tested here, each file by its first `describe`:

- [`as_on_arg_values.test.js`](as_on_arg_values.test.js): as on a value in an argument
- [`boolean_conditions.test.js`](boolean_conditions.test.js): a Boolean? resolved, and a presence test
- [`catch.test.js`](catch.test.js): catch — runtime
- [`if.test.js`](if.test.js): if — runtime
- [`if_statement_runs_in_place.test.js`](if_statement_runs_in_place.test.js): a statement if runs in place
- [`over.test.js`](over.test.js): over — all forms
- [`reduce.test.js`](reduce.test.js): reduce
- [`repeat_in_if.test.js`](repeat_in_if.test.js): repeat while — in an if block
- [`repeat_until.test.js`](repeat_until.test.js): repeat until
- [`repeat_while.test.js`](repeat_while.test.js): repeat while — state mutation loop
- [`size.test.js`](size.test.js): size — runtime
- [`subscribe.test.js`](subscribe.test.js): subscribe — initial value
- [`subscribe_params.test.js`](subscribe_params.test.js): subscribe — the handler's params
- [`unsubscribe.test.js`](unsubscribe.test.js): $unsub ends a subscription

## LLM Rules

- Prefer documented examples from specific keyword docs where present.
- Treat `ref` as an operator/ref-cell topic; see `../operators/ref.md`.

## Documents

- [`over`](over.md)
- [`reduce`](reduce.md)
- [`as` clauses](self_as.md)
- [`ref`](../operators/ref.md)
