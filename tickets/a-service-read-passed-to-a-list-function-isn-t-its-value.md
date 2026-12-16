---
created: 2026-12-15
---
# A service read passed straight to a List function isn't its value

A read of a service (`Command.args`, a Dir's `names`, an `.mjs` actor's no-arg read) written as a
List function's arg reaches it as the reply, not the value, on every target. Bound first
(`xs List[Text] = Svc.args`), it works everywhere. Found probing
`a-command-service-gives-a-program-its-command-line`; `main` has it, with an `.mjs` actor of the
same document standing in for `Command`.

```brevity
use Command

mode Text = List.first(Command.args)         // erlang: function_clause in brevity_list_first, {bv_re, …}

@count = {
  return List.size(Command.args)             // erlang: ex error
}

@lengths = {
  return List.map(Command.args, (a Text) -> Text.size(a))   // js: ex error
}
```

- **js:** `List.map`'s list is `this.#_read(…)` unawaited (`listOf` in
  `src/codegen/javascript/expressions.js` treats only a `FunctionCallExpr` as a call). `List.size`
  over the same read is right.
- **erlang:** a read that isn't marked a used value (`markFunctionValues`, `src/type_infer.js`)
  is `await_response_` bare, `{bv_re, V, Tag}`, not `bv_object_reply_`'d. `usedValues` takes
  only a call's args and an operation's operands, not a List function's (`ListMethodExpr`,
  `SizeExpr`, `OverExpr` …), and `markFunctionValues` walks only functions, not the file-level
  block.
- **rust:** they build, and reply wrong: `List.size(C.args)` over `["x", "yy"]` is `1`, and
  `List.first(C.args)` the whole list: the List function takes the reply as a list of one.

## Work

- Every List function's arg, and the file level, read as a used value, on every target.
- Tests: each shape above, runtime, on js, erlang and rust, through opre.
