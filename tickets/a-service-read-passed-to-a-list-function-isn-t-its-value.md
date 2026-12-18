---
created: 2026-12-15
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-service-read-passed-to-a-list-function-isn-t-its-value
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

## Done

A read of another actor given straight to a List, Text, Math or Blob function (`List.*`,
`Text.size`, `reduce`, `over`, `sortBy`, …) is bound first, as its type, as a bound one is
(`src/as_check.js` `builtinReads`/`hoistBuiltinArgs`, from `lowerStatement` and the file level's
`lowerConstructorBlock`): one lowering for every target, in place of marking it on each. It is bound
out of a statement, a file-level line, an `if`'s condition and a lambda's value (an expression
lambda reading one becomes `{ return … }`); not out of an `if`'s branch, a loop or a
short-circuit's right operand, where it might not run: filed as
`a-service-read-in-a-short-circuit-operand-isn-t-its-value` (`main` has it too).

Tests: `__tests__/opre/command` (`listed`): the ticket's three shapes, an `if`'s condition and a
lambda's value, through opre on js, erlang and rust.

### Probed

`Command.args` = `["--print","active","a\\b"]`, program `p`. Replies; `ex` is `ex: error`.

| Shape | main js | main erlang | main rust | branch js | branch erlang | branch rust |
|---|---|---|---|---|---|---|
| file level `List.first(C.args)` | `--print` | ex | whole list | `--print` | `--print` | `--print` |
| handler `List.size(C.args)` | 3 | ex | 1 | 3 | 3 | 3 |
| `List.map(C.args, lambda)` | ex | ex | ex | [7,6,3] | [7,6,3] | [7,6,3] |
| `Text.size(C.program)` | ex | ex | 0 | 1 | 1 | 1 |
| `if` condition (guard) | many | ex | few | many | many | many |
| in a lambda's value | [4,5] | ex | [2,3] | [4,5] | [4,5] | [4,5] |
| untyped bind `n = List.size(…)` | 4 | ex | 2 | 4 | 4 | 4 |
| named reply `count: List.size(…)` | 3 | ex | 1 | 3 | 3 | 3 |
| `reduce(0, C.args) …` | ex | ex | ex | 16 | 16 | 16 |
| two in one operation | 6 | ex | 2 | 6 | 6 | 6 |
| a class's function | 3 | ex | 1 | 3 | 3 | 3 |
| a class's cell in its constructor block | 3 | ex | 1 | 3 | 3 | 3 |
| `and`'s right operand | true | ex | false | true | ex | true (by chance) |
| `if` branch value | — | — | — | — | 3 | ex (filed) |

Not probed: `while` conditions, `sortBy`, Blob and Math functions (the same walk), the deferred
path.
