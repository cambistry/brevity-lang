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

## Sent back from review (2026-12-17)

Reviewed at `15d0a43e`, on `main` 40faedff. Probed with 14 more shapes on js, erlang and rust:
the three targets agree everywhere. Literal-union heads, `return unhandled` in a clause, a
recursive group, a group as a named or positional arg, a condition head under `|>`, a public
`@f` of three profiles (its service document lists all three), a `!` group writing a cell,
`(() -> "none", else -> "some")` with 0, 1 and 2 args, and an untyped name beside a literal all
answer as they should.

1. **Regression: a group bound to a function-typed name is refused.**

   ```brevity
   f (Integer) -> (Text) = (0 -> "z", else -> "o")
   ```

   | Form, in a body or at file level | `main` | branch |
   |---|---|---|
   | `(0 -> "z", else -> "o")` | `z` / `o`, all three targets | "function signature mismatch: expected (Integer) -> (Text), got () -> (Text)" |
   | `(0 -> "z", (m Integer) -> "a")` | compiles | same refusal |
   | `((m Integer) -> "a", else -> "o")` | refused (else not last, by `main`'s old rule) | same refusal |

   The group is typed by its empty `functionNode([], null)`, not its clauses. An untyped
   `g = ( … )` passed as `&g` to a `(Integer) -> (Text)` param compiles, so Want 4's rule
   exists; the typed binding doesn't use it.

2. **A group's value shows its hidden name on the wire.**

   ```brevity
   @mk = { return (0 -> "z", (s Text) -> s) }
   ```

   replies `re: "#<:~__clauses0>"` on every target (its `ty`, both profiles, is right). Stage A's
   review flagged `__clause` names leaking into errors; the errors here are clean.

3. **A clause after a union that takes it isn't refused.**

   ```brevity
   f = (
     (x Integer | Text) -> "either"
     (x Integer) -> "int"
   )
   ```

   compiles; clause 2 never matches. `shadows` (src/clause_lists.js) compares types with `===`,
   so a union or a type node is never seen to take a later clause's.

Not probed: a group as a cell's value.

### Before readying again

1. A group bound to a function-typed name, in a body and at file level, is checked by the rule
   a function-typed param uses (a clause takes each of the type's args and gives what it gives).
   A runtime test on every target, `main`'s two compiling forms among its cases.
2. A group's value has an address with no `__clauses` in it, as a lambda's value has; asserted in
   `overload_values.test.js`.
3. `shadows` sees an earlier union, or `Anything`, taking a later clause's types, with a
   compile-error test. If that's more than a narrow change, file it at the top of To Do and name
   it here.
