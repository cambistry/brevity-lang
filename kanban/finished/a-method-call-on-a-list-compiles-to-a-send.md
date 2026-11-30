---
created: 2026-11-27
---
# A method call on a List value compiles to a send

```brevity
@go = {
  xs List[Integer] = [1, 2]
  return xs.map((x Integer) -> x + 1)
}
```

Compiles, and on js becomes `this.#childSend(xs__1, [["#<:@0>"], "map"])`: a message to the list,
as if it were an actor. The reply is `ex: { go: 'error' }`. `map` isn't a List method (the forms
are `List.f(list)` and the bang forms on a list cell), so this should be a compile error naming the
missing method, as an unknown method on any value type is.

Done when calling a name that isn't a method of the receiver's value type fails to compile, with a test.

## Done (2026-11-29)

- `src/validate.js` (`checkMethodCall`): a call left on a value of a built-in scalar or a List
  (the parser takes their own methods, `Text.split(t, …)`, `List.map(xs, …)`, a cell's bang
  forms) names a method it hasn't: "'xs.map(…)': a List[Integer] has no method 'map'". A
  GraphemeText isn't judged: one built from a constructor document is an actor.
- `__tests__/core_types/namespace_methods.test.js`: a param named `Math` shadows the namespace,
  and is an Integer, so `Math.nope(1)` fails as a call on an Integer.
- Tests: `__tests__/core_types/list_validation.test.js`.
