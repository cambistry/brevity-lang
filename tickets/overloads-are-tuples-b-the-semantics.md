---
created: 2026-12-15
commit: https://github.com/cambistry/brevity-lang/compare/main...t/overloads-are-tuples-b-the-semantics
---
# Overloads are tuples, Stage B: a clause group is an overload

Stage B of `overloads-are-tuples` (design: `notes/overloads-are-tuples-2026-12-15.md`, "Building
it"). After `overloads-are-tuples-a-the-paren-syntax`. Mixed types in one process wait on
`typed-tree-{js,erlang,rust}-values-describe-themselves`.

```brevity
val |> (
  0 -> "zero"
  (n Integer) -> "n"
  (s Text) -> "text"
  else -> "other"
)
```

Want:
1. A clause group lowers to a hidden named overload (`fn = c1; fn << c2 …`), not one `if` chain
   of fixed arity: mixed arities and types in one group.
2. `else` is `(..._)`: any args, any arity, or none; last.
3. A bare value entry is a clause of profile `()`: it answers the call with no args only.
4. An overload value's type: an ordered shape of profiles. A call through it typed by the first
   clause its arg types fit, a union for a union or `Anything`; assignable to a function-typed
   param when a clause takes its args; the `%f` wire tag carries every profile.
5. Calling a tuple of function values (`h = (&f, &g); h(1)`) tries its slots in order;
   destructuring still reads them as data.

Runtime tests on every target for each.

## Decided (2026-12-16, on unblocking)

- **The `%f` tag of several profiles is the list,** `["%f", sig1, sig2, …]`, each a clause's
  profile in order: settled in `notes/opre-tagged-forms-2026-11-24.md` ("More than one is an
  overloaded function") and the overloads note's item 4 ("carries the list of profiles"); it's
  what `fnOf` encodes (src/type_enc.js).
- **A condition head** (`(t > 5) -> 3`) only where every clause has the same arity (always so
  under `|>`): the default the ticket leaned to.
- **Destructuring a named overload into its clauses** (`a, b = fn`) is refused: the default the
  ticket leaned to.

The tickets it waited on have landed: `overloads-are-tuples-a-the-paren-syntax` (b713fdd8) and
`typed-tree-rust-values-describe-themselves`. Stage A's follow-ups
`a-call-of-an-empty-overload-no-clause-is-appended-to-is-unhandled` and
`an-untyped-empty-overload-has-no-type` bear on items 1 and 4.

## Decided (2026-12-17, the user)

- **An overload holds only functions** (clauses, pattern matchers). A bare value is never a
  clause: a group with a value among its entries is a tuple, `((x Integer) -> "success",
  "failure")`, and beside a pattern it's an error ("Every entry of an overload is a clause"). This
  replaces Want 3. A no-arg clause is `() -> v`.
- The fallback is `else -> …`. `_ -> …` takes one arg only; the general form is `... -> { … }`.
  Neither parses yet: `a-discarded-param-binds-nothing` (To Do).
- Calling such a tuple isn't refused (`main` too): `a-call-of-a-value-that-isn-t-a-function-isn-t-refused`
  (Exterminate).

## Done

1. **A group is a named overload.** `lowerClauseList` (src/clause_lists.js) makes one function per
   clause; `settleClauseCalls` (src/parser.js) makes them an actor overload `__clausesN[!]`,
   named where bound (a file's `f = ( … )` and `@f = ( … )` are `f`'s clauses), lifted where
   written or bound in a body, the names it reads from its function passed first. A clause that
   would never be reached is refused ("clause 3 can never match: clause 2 before it takes every
   call it does").
2. **`else` is `(...__else)`**, last. Dispatch on every target now gives a rest param any number
   of args past its others, and a clause of no params only a call of none (both wrong on `main`:
   `f << () -> 0` took every call). A rest after other params binds the args past them (`main`:
   js and rust took the whole tuple, erlang didn't build).
3. **A bare value is never a clause** (decided above): a group with one among its entries is a
   tuple, `((x Integer) -> x + 1, 2)` (`@tupleWhole`); beside a pattern, "Every entry of an
   overload is a clause". A no-arg clause is `() -> v`. Tests: the profile describe's `() -> "none"`,
   the refusal in the compile-error describe.
4. **An overload's value** is typed `['%f', sig1, sig2, …]`, every clause's profile, in the typer
   and on the wire (`fnValueForm`, src/codegen/fn_signature.js). A call, through the value or
   direct, is typed by the first clause its args fit, joined with value heads before it that may
   match; a union or `Anything` arg, every clause it may reach. A function value given for a
   function type (src/assignable.js) fits when one of its clauses takes each of the type's args
   and gives what it gives (a wanted `()` reply takes any); `main` checked none.
5. **A tuple of functions** bound once to a name, in a body or a file, called: lowered to an
   overload of its slots' clauses in order (`&f` forwards; a lambda slot is its clauses; a clause
   with a rest param is copied). Taken apart, still its slots.

Also: a group inside a clause's body is lifted (fixes `an-overload-piped-inside-another-overload-s-clause-fails`,
in Exterminate; its test is in `clause_lists.test.js`); erlang passes a local holding a function
value (`&h`, `main`: "variable 'H' is unbound"); rust's class functions check an overload's arity;
named functions' types carry `writes`, so a message shows `->`, not `~>`.

Tests: `__tests__/functions/clause_lists.test.js` (profiles, else, values, body-local, `<<`,
pipe, lambda, class, writer, rest, nested), `__tests__/functions/overload_values.test.js`
(tag, calls through a value, union arg, passing, tuples local, file and lambda-slot, destructure,
the misfit refusals). Docs: `__tests__/functions/overload.md`.

Follow-ups (top of To Do): `an-overload-that-reads-its-function-s-names-is-no-value`,
`a-tuple-of-functions-is-called-wherever-it-stands`, `a-rest-param-s-profile-in-a-function-tag`.
Seen, filed already: `a-file-level-tuple-of-function-values-destructured-leaves-its-names-untyped`,
`rust-a-lambda-destructured-from-a-tuple-and-called-replies-null` (both unchanged).

### Probed

Run, `main` (5e367f58) beside the branch, js / erlang / rust. "=" : the three agree.

| Shape | main | branch |
|---|---|---|
| file group: `0`, Integer, Text, arity 2, `() -> "none"`, `else` | refused: "Every entry … is a clause" | `zero n text two none other` = |
| body-local group with `else`, reading a param, `g()`, `g(s, n)` | refused (same) | `10 0 -1 -1` = |
| `() \|> (else -> 1)`; `n \|> ((x, y) -> 2, else -> 3)` | refused (same) | `1 3` = |
| group in a `List.map` lambda | refused (same) | `["z","o"]`, tag `%t List [Text,Text]` = |
| `&f` of the file group, called | refused (same) | `n none` = |
| `f = (x Integer) -> 1; f << () -> 0; f << (...r) -> 2` | `0 1 0 0` all three | `0 1 2 2` = |
| `(a Integer, ...r)`, `x, y = r` | js, rust error; erlang no build | `5 a 5` = |
| `@ref = () -> &f`, f of 2 clauses | tag of clause 1 only | tag of both = |
| `h = &f; h(s)` | js, erlang `ty: Text` for 2; rust panics | `2`, `Integer` = |
| `h(v)`, v `Integer \| Text` | erlang no build; rust panics on Text | `n`/Text, `2`/Integer = |
| `apply(&h, s)`, h a local `&f` | erlang no build | `2` = |
| `&f` given to `(Boolean) -> (Integer)` / f `(Integer) -> Text` to `(Integer) -> (Integer)` | compile (js) | refused (js; a compile check) |
| local `h = (&f, &g)` called; `a, b = h` | — (`(&f,&g)` called: no type) | `n t`; `n t` = |
| `h = (&k, &g)`, k with `0`, arity 2, `else` | refused: arities differ | `zero two other other` = |
| file `h = (&f, &g)` called | js error, erlang no build, rust `null null` | `n t` = |
| `h = (&f, (t Text) -> t + "!", (b Boolean) -> n)` | refused: no type | `n a! 5` = |
| group param shadowing a name another clause reads | refused: heads share a type | `6 5` = |
| `(0 -> 1, (n Integer) -> "n")`, `(0 -> 1, else -> "other")` | `1 1`; `n other` | same = |
| group in a class's function, reading a field, `g()` | refused: heads share a type | `15 -1` = (rust fixed here) |
| clause writing a cell, in `@bump!` | refused (same) | `zero 0`, `bumped 5` = |
| group in a clause's body, piped | js error at run time (5) | `many one z` = |

Not probed: a group as a named arg's value; a public `@f = ( … )` of mixed profiles in its
service document.

## Sent back from review (2026-12-17), answered

Reviewed at `15d0a43e`. The three items, each fixed on the branch with tests on every target:

1. **A group bound to a function-typed name** (`f (Integer) -> (Text) = ( … )`, in a body and at
   file level) is checked as a function-typed param's arg is: each profile the type gives is taken
   by one of its clauses (`else` takes any args past its others), and gives what it gives
   (src/validate.js `checkFunctionTypeClauses`; the parser's string check leaves a group to it). At
   file level the group is its clauses, the first holding the type (src/parser.js `onGroup`); in a
   body, its lifted clauses. A call of one is typed by its clauses. On the way: `main`'s
   `f (Integer) -> (Text) = ()` with `f << …` clauses tagged its calls with the name (`ty: "f"`):
   typed by its clauses now (src/typing.js `typedClauses`). Refused: "'f' is declared (Integer) ->
   (Text), and no clause of this overload takes and gives that: (Integer) -> (Integer),
   (...Anything) -> (Integer)". Tests: `overload_values.test.js`, "bound to a function-typed
   name…" and its two compile errors.
2. **A group's value is a lambda where it's written:** `#<:mk:@0>`, numbered with the lambdas
   there (src/codegen/send_scopes.js `isHiddenOverload`, `valueAddressOf`, `liftedArms`, the arms
   table on every target). On the way: a function value's tag carried only its first profile
   when its type came from the typer (`k = &f`, then `k` replied): `fnTypeTag` takes every profile
   (src/codegen/enc_names.js); and on erlang and rust a local bound once to one of ours, replied,
   went out as its op label (`"~g"`, `main` too): its address now (src/validate.js
   `lowerFnRefReplies`). Test: `overload_values.test.js`, "a group's value is a lambda…".
3. **`shadows` sees a union** (or `Anything` in one) taking a later clause's type: src/clause_lists.js
   `takesType`, by the types' written members. Test: `clause_lists.test.js`, "a clause after one
   whose union takes its type…".

### Probed after the send-back

js, erlang and rust, `main` (40faedff) beside the branch:

| Shape | `main` | branch |
|---|---|---|
| file `f (Integer) -> (Text) = (0 -> "z", else -> "o")`, 0 and 5 | `z` / `o` | `z` / `o`, `Text`, all three |
| file `(0 -> "z", (m Integer) -> "a")` | compiles | `z` / `a`, `Text`, all three |
| file `((m Integer) -> "a", else -> "o")` | refused (old rule) | `a` / `a`, all three |
| body `k (Integer) -> (Text) = (0 -> "z", else -> "o")` | compiles | `z` / `o`, all three |
| typed group of the wrong reply, file and body | n/a | refused, the message above |
| `f (Integer) -> (Text) = ()` and `f << (0) -> "z"`, `f << (m Integer) -> "a"` | `z` / `a`, `ty: "f"` | `z` / `a`, `ty: "Text"` |
| `@mk = { return (0 -> "z", (s Text) -> s) }` | refused (mixed types) | `#<:mk:@0>`, both profiles |
| a group beside a lambda in one reply | n/a | `#<:both:@0>`, `#<:both:@1>` |
| `h = ( … ); k = &h; k(n), k(t), k` | n/a | `z`, `q`, `#<:through:@0>` with both profiles, all three |
| `k = &g; return k(n), k` (one clause) | js `#<:~g>`; erlang, rust `"~g"` | `#<:~g>`, all three |
| `(x Integer \| Text)` before `(x Integer)`; `\| null`; members reordered; `Integer \| Anything` before `Text` | refused: "the heads for one argument share a type" | refused: "clause 2 can never match" |
| `(x Integer)` before `(x Integer \| Text)`; `List[Integer \| Text]` before `Integer`; arity differs | refused: "share a type" (the first probed) | compiles |

Not probed: a typed group as a cell's value (`*` bind), a group's value sent to another actor and
called back.

## Sent back from review (2026-12-17, second), answered

Reviewed at `207f0a74` (based on 9ee8c030; `main` is now 99522e26). The first send-back's three
items hold on js, erlang and rust: in a body, `f (Integer) -> (Text) = (0 -> "z", else -> "o")`
answers `z` / `o`, and a group of the wrong reply or no clause for the declared arg is refused;
`@mk = { return (0 -> "z", (s Text) -> s) }` replies `#<:mk:@0>` with both profiles; a union
before a clause it takes is refused, the other order compiles. A group given to two function-typed
params of different profiles compiles.

1. **A typed group at file level isn't checked.**

   ```brevity
   f (Text) -> (Text) = (0 -> "z", (n Integer) -> "n")
   @go = (n Integer) -> f(n)
   ```

   | Where | `main` | branch |
   |---|---|---|
   | file level | refused (mixed types, `main`'s old rule) | compiles; `go(5)` answers `"n"` (`Text`) on all three: the declared type is ignored |
   | in a body | refused | refused: "'f' is declared (Text) -> (Text), and no clause of this overload takes and gives that: (Integer) -> (Text)" |

   At file level the type is put on the first clause (`onGroup`) and the rest aren't checked
   against it. `f (Boolean) -> (Text) = (0 -> "z", (s Text) -> s)` at file level is refused, so the
   check runs only in some file-level cases.

2. **A cell holding a group gives an internal error.**

   ```brevity
   f *(Integer) -> (Text) = (0 -> "z", else -> "o")
   @go = (n Integer) -> f(n)
   ```

   `main`: compiles, then js replies `ex: { go: 'error' }` and erlang doesn't build. Branch: "No
   type for this IntLiteral".

3. **The branch doesn't merge with `main`:** `src/assignable.js` conflicts with the Blob landing
   (99522e26, `widenLiteral`).

### Before readying again

1. A typed group at file level is checked as one in a body is, every clause against the declared
   type; a compile-error test with the shape above, and the body's test beside it.
2. A cell holding a group (`f *(…) -> (…) = ( … )`) works, with a runtime test on every target,
   or is refused with a message saying why.
3. Rebased onto `main`, its tests run there.

### Answered

Rebased onto `main` (99522e26): `src/assignable.js` kept the Blob landing's `widenLiteral` comment,
`clauseFits` above it.

1. **A typed group at file level is checked.** A value head (`0 -> …`) is folded into the clause
   after it of its shape (src/value_clauses.js `settleGroup`), and the fold dropped the first
   clause's declared type: it goes along with it. Tests: `overload_values.test.js`, "at file
   level, each clause is checked…" and "in a body, the same", the review's shape in each.
2. **A cell holds a group.** A file's cell values are lifted as a body's are (src/parser.js
   `settleClauseCalls`), and a typed cell's function or group is checked against its type, at
   file level and in a body (src/validate.js `checkFunctionTypeClauses`; `main` checked no
   cell's). Calling a cell's function value: erlang emitted `get(state_b_c)(N)` (no build, `main`
   too), it's dispatched as a local's (src/codegen/erlang/expressions.js); rust named a body
   cell as a local (`&d`, no build, `main` too), it's read as a cell
   (src/codegen/rust/expressions.js). Tests: "a cell holds a group, and a group set into it"
   (file cell, body cell, `c <- ( … )` in a writer), and two compile errors.

Filed: `js-a-lambda-held-in-a-cell-called-errors` (Exterminate): a plain lambda in a cell, called,
errors on js, `main` too.

### Probed after the second send-back

js, erlang and rust, `main` (99522e26) beside the branch:

| Shape | `main` | branch |
|---|---|---|
| file `f (Text) -> (Text) = (0 -> "z", (n Integer) -> "n")` | refused (mixed types) | refused: "'f' is declared (Text) -> (Text) … (Integer) -> (Text)" |
| the same in a body | refused | refused, the same message |
| file `f (Integer) -> (Text) = (0 -> "z", (n Integer) -> "n")` | refused | compiles |
| file `f (Boolean) -> (Text) = (0 -> "z", (s Text) -> s)` | refused | refused |
| file cell `c *(Integer) -> (Text) = (0 -> "z", else -> "o")`, 0 and 5 | js `ex: error`, erlang no build (the branch before: "No type for this IntLiteral") | `z` / `o`, all three |
| body cell `d *(Integer) -> (Text) = ((m Integer) -> "a", else -> "o")` | erlang, rust no build | `a`, all three |
| `c <- (0 -> "y", else -> "x")` in a writer, then `c(0)` | n/a | `y`, all three |
| cell group of the wrong reply, file and body | compiles | refused |
| cell lambda of the wrong reply, `c *(Integer) -> (Text) = (m Integer) -> 1` | compiles | refused: "this function is (Integer) -> (Integer)" |
| file cell holding a lambda, called | js error; erlang, rust no build | js error (filed); erlang, rust `a` |
| body cell holding a lambda, called | js error; erlang, rust no build | js error (filed); erlang, rust `b` |
| file cell holding `&g`, g a group, called | js `z`; erlang, rust unsettled (the probe's script, with the lambda cells, didn't build) | `z`, all three |

Not probed: a cell's group sent to another actor and called back.
