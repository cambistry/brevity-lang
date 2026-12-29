---
created: 2026-12-22
commit: https://github.com/cambistry/brevity-lang/compare/main...t/codegen-s-refusals-are-the-front-end-s
---
# Codegen's refusals are the front end's

Follow-up of `compile-errors-are-front-tests`, and of `split-pre-codegen-tests-into-front-test-files`'s
review (2026-12-26), which kept these tests with the targets (merged from
`the-refusals-a-codegen-throws-are-lowered-into-the-front-end`, the user, 2026-12-28). A refusal is a front-end rule
(notes/front-end-tests-2026-12-22.md decision 5), and these are decided in codegen, so their tests
stay on the targets:

| Refusal | Where it's decided | Tests |
|---|---|---|
| `Param defaults form a cycle: a → b → a` | `src/param_defaults.js` `orderParamsForDefaults`, called by each codegen (and `super_calls`) | `functions/params.test.js`, `classes/delimited_form.test.js` "defaults that name each other are an error" |
| `A declared actor as a value outside the actor that declares it requires a fileName` | `src/codegen/wire_labels.js:70` | `classes/actor_value.test.js` "outside the actor that declares it, it needs a fileName", `self/self_class.test.js` "class as a value without fileName fails to compile" |
| `Cannot set 'x' — only 'ref' variables and actor references support '<-'` | js `src/codegen/javascript/statements.js:1017`, rust `src/codegen/rust/statements.js:2375`, each its own; erlang's in-process `compile` emits the source, and the erlang project's run refuses it elsewhere | `operators/set.test.js` "non-ref scalar — set is compile error", `operators/ref.test.js` "put to non-ref → compile error" |

## Want

- Each refused in the front end, once: the cycle where the params are checked, the `fileName` where
  the address is lowered, `<-` where names resolve (the binding says what it is).
- The tests moved to the file's `.front.test.js`, as the split moved the rest, each with its source
  and expected error; the per-target throws gone.
- notes/front-tests-beside-their-sources-2026-12-26.md's decision 2 then loses its "until lowered"
  clause.

## Done

Each refusal is decided once, in the front end; no target throws one.

- **The defaults' cycle:** src/param_defaults.js splits the order from the check. `checkDefaultOrder`
  refuses a cycle and a default naming its own param; src/validate.js `checkEveryParamDefaults`
  runs it first, over every params list (a function's, a lambda's, a class's). Codegen's
  `orderParamsForDefaults` keeps only the order, a cycle met there `internal:`.
- **The `fileName`:** src/actor_values.js `addressActorValues`, run in src/compile_ast.js after
  validation and flattening, writes each `ActorValue`'s whole address (`declaredAddress`, a contract
  field), refusing one outside its declarer with no `fileName`. js, erlang and rust read it;
  `actorAddress` (src/codegen/wire_labels.js) no longer refuses.
- **`<-` on a non-cell:** src/validate.js `refuseNonCellSets`, before the params are renamed so its
  message names the source's param. A `SetStatement` on a name bound to anything but a cell (a
  value, a function, a class, a namespace) is refused, but for a ref param (`x *Integer`) and an
  actor's own params (a class's, the header's, settable on `main` with or without `*`: filed,
  `an-actor-s-param-is-settable-with-or-without-its-star`, Inbox). A public name's (`@f <- v`)
  stays the published cells' check. js's and rust's codegen throws and src/param_scope.js's copy
  are gone. Erlang, which compiled these on `main`, refuses them too.
- **Found in the probe, the same rule:** a set of several values (`x <- 1, label: "a"`, an
  `ActorSetStatement`) on a name whose type holds no actor is refused in the front end
  (`Cannot set 'x': it doesn't name an actor`), where only rust refused it, in codegen, and js and
  erlang erred at run time. Rust's copy, which also refused a legal set on a file's held actor
  (`b = Store(0); b <- 7, label: "x"`, `re: 7` on js and erlang), is now an `internal:` naming its
  gap: filed, `rust-a-set-of-several-values-on-a-file-s-held-actor-has-no-dispatch`, Exterminate.
- **Tests,** moved to front files with current syntax (the `<-` ones were in the abandoned `-->`
  `end` form, so they failed at parse, never at the refusal):
  `front/functions/params.front.test.js` (a function's, a lambda's, a class's function's cycle,
  a default naming itself), `front/classes/delimited_form.front.test.js` (a class's params),
  `front/classes/actor_value.front.test.js` (the two `fileName` refusals, and each address, the
  contract field's test), `front/operators/set.front.test.js` (a local, a param, a param holding
  an actor; several values on a value and on a cell). Their copies in `functions/params`,
  `classes/delimited_form`, `classes/actor_value`, `self/self_class`, `operators/set` and
  `operators/ref` are removed.
- notes/front-tests-beside-their-sources-2026-12-26.md decision 2 loses its "until lowered" clause.

### Probed

Compiled on `main` (cbb4f96b7) and the branch, each target; the held-actor set and the file
constant's set also run on js and erlang (and rust for the constant).

| Shape | `main` js / erlang / rust | branch js / erlang / rust |
|---|---|---|
| a function's, a lambda's, a class function's, a class's params' cycle | refused / refused / refused | the same |
| a default naming its own param, no cell of that name | refused ×3 | the same |
| the same, a cell of that name in the file or the class (`n *Integer = 3`, `f = (n Integer = n) -> n`) | the cell's value ×3 (a class's own params: refused ×3) | refused ×3 |
| several values on an `Anything` holding an actor (`b Anything = Store(4); b <- 7, label: "x"`) | set ×3 | refused ×3 |
| defaults in order (`a = b + 1, b = 2`) | ok ×3 | ok ×3 |
| `<-` on a local value, a param, a param holding an actor, a function, a class, `Math` | refused / **ok** / refused | refused ×3 |
| `<-` on a ref param, a class's param, a header param, a file constant (`k = 3`) | ok ×3 | ok ×3 (`k`: `re: 1` ×3 both) |
| several values on a value, on a cell | ok / ok / refused (run: js, erlang error) | refused ×3 |
| several values on a local actor, a pointer cell | ok ×3 | ok ×3 |
| several values on a file's held actor | ok / ok / refused (wrongly) | ok (`re: 7`) / ok (`re: 7`) / `internal:` (filed) |
| a declared actor outside its declarer, a factory file's `class`, no `fileName` | refused ×3 | the same |
| a class's value from its declarer | ok ×3 | ok ×3 |

Not probed: the deferred path; a set through `as`; a remote program's own params.

## Accepted in review (2026-12-28), two rules confirmed

- **A default naming its own param is refused,** whatever the file or the class holds by that name
  (notes/param-default-expressions-2026-11-10.md, Order).
- **Several values set on an `Anything` are refused,** as one value is: its type holds no actor. A
  union with an instance (`Store | Text`) and `Actor` take them.
