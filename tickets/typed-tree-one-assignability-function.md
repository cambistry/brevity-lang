---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/typed-tree-one-assignability-function
---
# Typed tree: one assignability function

Phase 1 of `notes/typed-tree-2026-12-09.md` (decision 5, and the literal rule under "Rules
settled").

Today a rule is implemented more than once: a Decimal literal into a `Float` is accepted by a bind
(`x Float = 1.5`) and a param default, refused by a return ("a path returns Decimal") and a term's
field ("'Decimal' is not assignable to 'Float'").

Want: one function, `assignable(from, to)` over encoded types, that every check, overload choice and
literal uses; the checks' own comparisons go. The literal rule in it: a literal takes the numeric
type declared where it's written, when it's exact in it (an Integer literal into a Decimal or a
Float, a Decimal literal into a Float; a Float literal into a Decimal refused).

Tests: the literal rule in each place (a bind, a default, a return, an arg, a term's field), on
every target, compiled and run.

The reply-shape matrix's report (`the-reply-shape-matrix-builds-through-each-target-s-compiler`)
is read before and after: no row worse, the rows turned green named in the Done section.

## Decision (2026-12-09, the user's): exact and at least as wide

A literal goes only into a numeric type at least as wide as its own that holds it exactly: an
Integer literal into a Decimal or a Float, a Decimal literal into a Float. A Decimal literal into an
Integer (`x Integer = 1.0`) is a compile error, whatever its value.

## Decision (2026-12-13, the user's): an expression is worked out, then converted

An expression of literals is worked out in its own type, then converted to the declared type:
`e Float = 7 / 2` is an Integer division, 3, made 3.0. "Exact" is by type, not by value: an Integer
literal a Float can't hold exactly (`x Float = 9007199254740993`) is converted as the type converts
it, rounded.

## Done

On `t/typed-tree-one-assignability-function` (`WIP:` commits):
- `src/assignable.js`, `assignable(from, to, opts)`: the one rule over encoded types: the same,
  `Anything`, an instance as an `Actor`, unions (each member given, any member wanted), Lists by
  element, a `Tuple` hold and a shape, a remote's type by its document's name (`remoteName`), a
  class's ancestors (`supertypes`), and the literal rule (`literal`, the value's node).
- **The literal rule:** a literal takes the numeric type declared where it's written when it's at
  least as wide as the literal's own: an Integer literal a Decimal or a Float, a Decimal literal a
  Float; a Float literal no other; a Text literal a Blob. Per the note's list, by category: the
  value isn't checked for binary exactness (`ratio *Float = 3.14` stands, as the tests have it).
  An expression of literals alone (`e Float = 7 / 2`) takes it too: worked out in its own type,
  then converted as `as` converts (`widenLiteral` makes it an `AsExpr`): 3.0. An Integer literal a
  Float can't hold exactly is converted, rounded (`9007199254740993` is 9007199254740992).
- `widenLiteral`: a literal so taken is written as a literal of that type, so every target makes
  that type's value. Without it, rust didn't build `x Decimal = 2; x + 0.5`, and erlang held
  `x Float = 1.5` as a Decimal and raised on `x / 2.0e0`.
- Its users, their own comparisons gone: `validate.js`'s `assignableEnc` (13 call sites, the class
  ancestry now `inClasses`), the arg check (`acceptsArg`), the bind and cell-write check (`fits`;
  `LITERAL_FORMS` gone, which let any numeric literal into any numeric type), the declared-return
  check, the Text-method arg check, `checkAnnotationValue`; `type_defaults.js` (its table let a
  Float literal into a Decimal); `type_value_reads.js`'s copy; `type_infer.js`'s `typesCompatible`.
- New: `checkParamDefaults`. A function param's literal default wasn't checked at all
  (`(x Integer = 1.5e0)` compiled).
- Before, per place: a bind and a default took every numeric literal into every numeric type; a
  return, an arg and a term's field refused them all. Now each place takes the three widenings and
  refuses the rest.
- Overload choice keeps a literal as its own type: a literal among clauses picks per target on
  `main` already (js and erlang differ). Filed: `a-literal-arg-to-an-overloaded-function-picks-its-
  clause-differently-per-target` (To Do, top).
- A List literal into a `List[Decimal]` stays refused: that's the open
  `a-list-of-integer-literals-fits-a-list-of-decimal`.
- `__tests__/types/literal_into_type.test.js`: each place's widenings run on every target, the
  reply's arithmetic the declared type's; one refusal a place, and the Float literal's.
- `npm run test` green, rebased on `main` de96646f: 30349 and opre 98.

### Probed

| shape | `main` | branch (js, erlang, rust) |
|---|---|---|
| bind, Integer into Decimal or Float, Decimal into Float | compiles; rust doesn't build `x Decimal = 2` used, erlang raises on `x Float = 1.5` used | compiles and runs right |
| bind, a narrowing (Decimal or Float into Integer, Float into Decimal) | compiles | refused |
| default, the same nine pairs | all compile | 3 compile, 6 refused, as a bind |
| return, arg, term's field: the three widenings | refused | compile and run right |
| return, arg, term's field: the narrowings | refused | refused |
| an expression of literals, `e Float = 7 / 2` | 3 | 3.0, js, erlang, rust; and `d Decimal = 7 / 2` 3 |
| `7 / 2` into a Float as an arg, a return, a default, a term's field, an `if`'s branch, a cell declared and written (`9 / 2`) | — | 3.0 (4.0), js, erlang, rust, browser |
| `x Float = 9007199254740993` | — | 9007199254740992, js, erlang, rust, browser |
| a literal arg among clauses (`first(2)`, `kind(2)`) | js and erlang differ | the same as `main` (filed) |
| every reply-shape matrix shape, rebased on `main` de96646f (3237 a target, matrix and harvested reads, every form and place) | — | generated code identical to `main`'s on js, erlang and rust; the same refusals (120 js and erlang, 149 rust), word for word |
| the report's 17 programs | — | generated code identical, js, erlang and rust |
| a cell write, `d <- 2` (Decimal), `f <- 1.5` (Float), then arithmetic | — | 2.5 and 0.75, js and erlang |

Run on js, erlang and rust (the test file: browser too).

The reply-shape report, before and after: every row it builds compiles to the same code on `main`
and the branch, so no row is worse and none turned green; the baseline is the report ticket's
(`the-reply-shape-matrix-builds-through-each-target-s-compiler`, on `main`). The rows this
ticket's rule changes (a literal into a wider declared type in a return, an arg, a term's field)
aren't in the matrix: its reads write no widening. They're `literal_into_type.test.js`'s.

### Done for the send-back (2026-12-13)

- `literalsOf` sees through an `if`: an `if` whose every branch's value is a literal (or an
  expression of them, or another such `if`) is a value of literals, each taken or refused by the
  declared type and widened where taken. `assignable` judges the literals before a union, so
  `if (c) 1 else 2.5` (Integer | Decimal) goes into a Float.
- `literalsType`: such a value's type where inference gives none (branches of different types):
  its literals', a union where they differ. The arg, bind, cell, return and default checks fall
  back to it, so a narrowing in an `if` is refused in each place. On `main` and before this, each
  check skipped the `if` as untyped and let every narrowing through.
- `checkParamDefaults` checks a default of literals alone, not only a bare literal:
  `(x Integer = 1 + 0.5)` is refused.
- Tests: `literal_into_type.test.js`'s second script runs an `if` of literals in a bind, an arg, a
  return, a term's field, a cell declared and written, and a default of an expression, on every
  target; one refusal a place.

| shape (js, erlang and rust alike) | `main` | branch |
|---|---|---|
| bind, `x Float = if (c) 1 else 2`, `x Decimal = if (c) 1 else if (d) 2 else 3` | compiles | compiles, widened |
| bind, `x Float = if (c) 1 else 2.5` | compiles | compiles, widened |
| bind, `x Integer = if (c) 1 else 2.5` | refused ("Cannot render Decimal as Integer") | refused, "a value that can be Integer \| Decimal" |
| bind, `x Decimal = if (c) 1 else 2.5e0` | compiles | refused |
| untyped bind, `x = if (c) 1 else 2.5` | compiles | compiles (no declared type) |
| arg into a Float, an Integer | both compile | widened; refused |
| return `: Float`, `: Integer` | refused; compiles | compiles; refused |
| cell `x *Float = if (true) 1 else 2`, a write `x <- if (c) 1 else 2` | refused | compile, widened |
| cell write into an Integer, `x <- if (c) 1 else 2.5` | compiles | refused |
| term's field, Float and Integer | both compile | widened; refused |
| default `(x Float = 1 + 0.5)`, `(x Integer = 1 + 0.5)` | both compile | compiles; refused |
| reply-shape matrix (9711 compiles) and the 17 programs (51) | — | generated code identical to `main`'s |

## Sent back from review (2026-12-13)

A regression: a bind of an `if` of literals into a wider type compiles on `main` and is refused on
the branch (`literalsOf` sees no literal through an `if`). Compiled on js, erlang and rust, `main`
(origin/main) beside the branch (339cf615):

```brevity
x Float = if (c) 1 else 2
```

| Place | `main` | branch |
|---|---|---|
| bind, `x Float = if (c) 1 else 2` | compiles | "Cannot bind 'x Float' to a value that is Integer" |
| arg, `f(if (c) 1 else 2)` into a Float | compiles | compiles, not widened |
| return, `(c Boolean) : Float -> if (c) 1 else 2` | refused | refused |
| cell, `x *Float = if (true) 1 else 2` | refused | refused |

The branch literals are written where the Float is declared, so the rule takes them in each place.

Also a gap left: a default of an expression of literals isn't checked, `(x Integer = 1 + 0.5)`
compiles (`checkParamDefaults` checks only a bare literal), on `main` and the branch alike.

Before readying again:
1. An `if` whose branch values are literals (or expressions of them) takes the declared type in a
   bind, an arg, a return and a cell, its literals widened; a narrowing is refused. Tests on every
   target, run.
2. A param default of an expression of literals is checked as a bind's is.

The expression-of-literals reading and "exact" by category: settled, see the decision of
2026-12-13.

## Sent back from review (2026-12-13, second)

The first send-back's two points are fixed and tested (52660c1d). A regression the fix added: an
`if`'s literals are widened as a group into the one member that takes them all, so a literal whose
own type the declared union holds is widened anyway. Seen in the tree after compiling, js; erlang
and rust compile the same:

```brevity
x Integer | Decimal = if (c) 1 else 2.5
```

| Place | `main` | branch |
|---|---|---|
| bind, `Integer \| Decimal` | `1` Integer, `2.5` Decimal | `1` Decimal, `2.5` Decimal |
| return, `: Integer \| Decimal` | the same | `1` Decimal |
| arg into `(x Integer \| Decimal)` | the same | `1` Decimal |
| bind, `Integer \| Float` | `1` Integer, `2.5` Decimal | `1` Float, `2.5` Float |

A lone literal keeps its own type in a union (`x Integer | Decimal = 1` stays an Integer); each
branch's literal should too.

Before readying again:
1. `widenLiteral` widens each literal on its own: kept where the declared type holds its own type,
   else widened to a member that takes it. Tests on every target, run: a bind, a return and an arg
   of `if (c) 1 else 2.5` into `Integer | Decimal`.
2. ADD A SECTION TO THIS TICKET SAYING HOW EACH SEND-BACK POINT WAS ADDRESSED, BOTH SEND-BACKS,
   POINT BY POINT. THE FIRST SEND-BACK GOT NONE: THE DONE SECTION WASN'T TOUCHED AFTER IT. A
   TICKET READIED WITHOUT ONE COMES BACK AGAIN.

## The send-backs, point by point (2026-12-13)

### First send-back

1. **An `if` of literals takes the declared type in a bind, an arg, a return and a cell, widened;
   a narrowing refused; tests on every target, run.** Done (52660c1d). `literalsOf`
   (src/assignable.js) reads through an `if` whose every branch's value is a literal or an
   expression of them. `literalsType` gives such an `if` its literals' type where inference gives
   none, and the arg, bind, cell, return and default checks fall back to it: before, each skipped
   an `if` of differing branches as untyped, and let every narrowing through, on `main` too.
   - Bind `x Float = if (c) 1 else 2`: compiles, widened (was refused on the branch).
   - Arg `f(if (c) 1 else 2)` into a Float: widened (was compiled unwidened).
   - Return `(c Boolean) : Float -> if (c) 1 else 2`: compiles, widened (refused on `main`).
   - Cell `x *Float = if (true) 1 else 2`, and a write `x <- if (c) 1 else 2`: compile, widened
     (refused on `main`).
   - Narrowings refused in each place: `x Integer = if (c) 1 else 2.5`, `x Decimal = if (c) 1 else
     2.5e0`, an Integer arg, return, field and cell write of `if (c) 1 else 2.5`.
   - Tests: `literal_into_type.test.js`, the script `ifs`: a bind, an arg, a return, a term's field,
     a cell declared and written, run on js, erlang, rust and browser; a refusal for each place.
2. **A param default of an expression of literals is checked as a bind's is.** Done (52660c1d).
   `checkParamDefaults` checks a default of literals alone (a literal, or an expression or `if` of
   them), not only a bare literal: `(x Integer = 1 + 0.5)` is refused ("Param 'x': its default is a
   Decimal, and it takes an Integer"); `(f Float = 1 + 0.5)` compiles and runs as 1.5. Tests: the
   `ifs` script's `defaulted`, run on every target, and the refusal.

### Second send-back

1. **`widenLiteral` widens each literal on its own: kept where the declared type holds its own type,
   else widened to a member that takes it. Tests on every target, run: a bind, a return and an arg
   of `if (c) 1 else 2.5` into `Integer | Decimal`.** Done. `widenLiteral` widens each value an
   `if` gives on its own (`branchValues`): one per branch, kept where the declared type holds its
   literals' own type, else widened into a member that takes them. A value of operators stays one
   value, worked out in its own type and converted whole (the decision of 2026-12-13): `1 + 0.5`
   into `Integer | Float` is a Decimal sum made a Float, not an Integer beside a Float.
   - `x Integer | Decimal = if (c) 1 else 2.5`, its return and its arg: `1` an Integer, `2.5` a
     Decimal, as on `main`.
   - `x Integer | Float = if (c) 1 else 2.5`: `1` an Integer, `2.5` a Float.
   - Tests, in the `ifs` script, run on js, erlang, rust and browser: the bind, the return and the
     arg into `Integer | Decimal` (each fails on 52660c1d, the reply tagged Decimal for `1`), and the
     bind into `Integer | Float`.
   - Rust didn't build an `if` of branches of different types into a union, on `main` too: each
     branch was emitted as its own Rust type (`BigInt` beside `BvDecimal`). An `if` whose branches'
     types are known and differ is a `Value`, each branch made one (src/codegen/rust/expressions.js,
     `genRustIfExpr`), a Decimal literal as a Decimal is (src/codegen/rust/types.js,
     `convertBranchExpr`). Rust holds a Decimal in a `Value` as a number, as a Float: its tagger
     takes such a number in a slot with Decimal and no Float as the Decimal (`bv_ty_of`), as it
     already took a whole one.
   - Filed: `a-float-in-a-union-slot-is-tagged-integer-when-whole` (Exterminate). On every target,
     `main` too, a whole Float in an `Integer | Float` slot is tagged Integer, so the `Integer |
     Float` test replies the right tags with `1` widened or not; the three `Integer | Decimal` tests
     are the ones that tell.
   - Reply-shape matrix and the 17 programs, js, erlang and rust (9762 compiles): generated code
     identical to `main`'s, the rust tagger's one added line aside.
2. **A section saying how each send-back point was addressed.** This one.

### The two open questions, answered (2026-12-13)

1. **`e Float = 7 / 2` is 3: an Integer division, then converted.** Done. `widenLiteral` makes an
   expression of literals `expr as T` where it stands (`convertInPlace`), so each target works it
   out in its literals' type and converts it with its `as`. A lone literal is still written as the
   type's literal. Tests, in the first script, run on js, erlang, rust and browser: a bind (`e Float`
   and `d Decimal`, both 3), an arg, a return, a default, a term's field, an `if`'s branch, and a
   cell declared (`7 / 2`, 3.0) and written (`9 / 2`, 4.0).
2. **`x Float = 9007199254740993` is converted as the type converts it.** It compiled already;
   tested now, on every target: 9007199254740992.
