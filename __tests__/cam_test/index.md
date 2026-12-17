# Plover Test Messages

LLM orientation: this directory covers test-only Plover messages used by the test
harness. These messages are for inspection and controlled mutation.

## `test.get`

Reads actor state:

```json
{ "id": "1", "test": { "get": "~count" }, "fr": "t" }
```

Reads a cell by its wire name (`~x`, `x`). A child actor's cell is read with `target`, the run of wire names that reaches it, space-delimited: `{ "get": "~value", "target": "~o ~inner" }`.

## `test.set`

Exercises an actor's `set` path through the test harness. Tested cases include:

- single positional set
- positional plus named args
- setting child actor state by target
- nested target paths

## `test.update`

Exercises an actor's `update` path through the test harness.

## `test.op`

Dispatches public or private ops directly for tests. It does not bypass schema
validation: an op with args still needs a `ty`, or it is refused with
`schema_required`, as from anyone.

A protected op is spelled with a leading `~` (`~double`), as on the wire. A `to`
is forwarded, so a protected cell is set from inside by
`{ "test": { "op": { "$set": 5 }, "ty": "Integer", "to": ":~val" } }`.

## LLM Rules

- Treat these as test harness messages, not ordinary application protocol.
- Use them when documenting tests or examples that inspect internal state.
- Use normal public handlers for application-facing behavior.
