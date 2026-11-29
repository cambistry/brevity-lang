---
created: 2026-11-29
---
# An own call's reply as a built-in method's arg should be read as its type

Found 2026-11-29 working `file-of-c-binds-a-typed-address`. On `main`:

```brevity
sp = (t Text) -> Text.split(t, "\n")
@c = {
  n Integer = List.size(sp("a\nb"))   // ex: error
  return n
}
```

`sp(…)`'s reply comes back in its wire form (an array), and `List.size` gets it as is, so it
fails. Bound first (`xs List[Text] = sp(…)`), it's read into its type and works. The same holds
for a view read on a cell (`List.size(c.lines)`), which is a call to the type's entry.

Want: a call to the actor's own function (or a type's entry), as the arg of a built-in method
(`List.*`, `Text.*`, …), is read as the type its function gives, as it is as an operand
(`src/call_types.js` marks operands) or a field's object (`f().field`). Every target.

## Done (2026-11-29)

- `src/call_types.js` types an own call that is a built-in method's arg (`List.*`, `Text.*`,
  `Blob.*`, `GraphemeText.*`, `Math.*`), and `src/as_check.js` reads it as that type before the
  built-in takes it. A view read on a cell is an entry's call, so it's covered too.
- Tests: `__tests__/functions/own_call_as_built_in_arg.test.js` (every target).
