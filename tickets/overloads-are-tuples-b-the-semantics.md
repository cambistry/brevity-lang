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
