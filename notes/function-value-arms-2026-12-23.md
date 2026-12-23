# A function value's arm is its path — 2026-12-23

Supersedes the last bullet of `lambda-address-2026-11-30.md` ("How a target names the arm that
answers it is its own"), and settles, for addresses, decisions 1 and 5 of
`codegen-decides-nothing-2026-12-22.md`. Ticket `the-lowered-tree-names-each-function-value-s-arm`;
its decisions are the user's, 2026-12-23.

## Decision

1. **One table, in the front end.** After the typer, `nameFnArms` (src/fn_arms.js) walks the
   program once and names each function value written in it: a lambda, a local named function, a
   `{{ }}` hole, a hidden overload taken as a value.
   - On its node: `at`, its address relative to the actor whose code holds it (`:g:@0`, `:g:h`,
     `:@0`), as `lambda-address-2026-11-30.md` spells it.
   - In the program: `ast.arms`, a row each, `{ at, actor, op, fn, ty }`. `actor` is the name of
     the actor or class whose arm answers (null for the file's); the field is `actor` because
     `owner` is already a type declaration's. `op` is the arm, `fn` the body that arm runs, and
     `ty` its type.
   - Each target emits the table as data and routes by it: js's `arms` map, erlang's
     `bv_lambda_arm_` clauses and rust's `bv_lambda_arm` match are its rows. None numbers or
     names an arm by its own rules.
   - The same walk names each node's sending scope (`sendFromOf`), as it did when it ran in
     each target.
2. **An arm's op is its path,** relative to its actor: `two:@0`, `~two:g`, `get:f`. No `@N`
   selector is counted anywhere. The `@` stays in a path: it marks a function written there,
   counted per scope in source order, against a run-time id.
   - A target's own name for a lambda (its capture fields', `_cap__lambda_3_v`) is its row's
     index in the table, the same on every target.
   - A `{{ }}` hole is the arm at its hole's path. The function lifted for it is named for that
     path as a public function is (`@template:@0`, its op `template:@0`). At an actor's level the
     path is itself the name (`@0:@0`), a synthesized name kept whole on the wire, as `@0` is. A
     named closure a hole reads (`label = "top {{ n }}"`, lifted as `@0`) keeps its own name.
   - A name holding a `:` is a path: on the wire it is the whole token.
3. **Paths are resolved at run time; types never are.** A path's run-time parts (an instance
   token in front, a construction id last) are matched at run time, as before. Every row's `ty`
   is set in the front end: a lambda's from the typer, which also types each clause of a group
   (`(0 -> "z", else -> "o")`), and an actor function's as its value's (each clause's profile).
   A row with no type is a compile error.
4. **A singleton's class has its cell's token** (`cellToken`, src/singleton_classes.js
   `nameClassCells`): `Outer_singleton` is at `~Outer`, a public cell's at `Outer`. An address of
   a class declared in it is under that token (`#<:~Outer:~Box:1:~f>`), and so is an actor's
   path in the file (`~Outer:~Inner`).
5. **Every lambda value is its rooted address** on every target, whether it is passed to a
   function of its own actor, another actor's or the file's. No local dispatch key stands for it.
   So a class's lambda given to the file's function is called back in the class.

## Why

On `main` the three targets numbered one program's arms three ways, by each one's emission order
(Box's `:get:@0` was `@0` on js and erlang, `@5` on rust). Three accepted branches had each added a
fourth way to route a class's function value back to it.

## Open

- A private function's row (`:~helper`, answered by `~helper`) is still made by a shared helper
  in codegen (`ownFnArms`), outside the table.
- A capture-free lambda is still a `Function` node carrying `at` and `ty`, not an `FnAddress`
  node with its body in the table (decision 1's node). `Closure` is
  `a-closure-construction-is-one-node`.
- A local named function's type has its writes unsettled (`(Integer) ~> (Integer)`); an
  anonymous one's is settled.
