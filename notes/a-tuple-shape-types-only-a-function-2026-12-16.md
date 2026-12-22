# A tuple shape types only a function — 2026-12-16

The user, 2026-12-16, reviewing `overloads-are-tuples-a-the-paren-syntax`. Supersedes, in
`tuple-is-a-form-2026-12-07.md`, "**Shapes are types.** `(Text, n: Integer)` is a type, written in
the form": a shape is not a type a name can hold. The rest of that note stands.

## The rule

- **A tuple shape shapes a function: its args and its reply.** `(a Integer, k: Integer) -> …` and
  `: (Text, Integer)` are the function's type. The shape is the call and the return, not a value
  of its own.
- **A bound name is never typed by a raw shape,** positional or named: not a param, not a local,
  not a member of a union.
  ```brevity
  sum = (o (Integer, Integer)) -> …             \ refused: a param typed by a shape
  fn = (a (Text, Text), b (Integer, Integer)) -> …   \ refused
  items (Text, Text) = "A", "B"                 \ refused
  o (Integer, Integer) = (n, n + 1)             \ refused
  o (Integer, k: Integer) | null = …            \ refused: a shape in a union
  ```
- **A tuple a name holds takes a formal type:** `term`, or another type definition.
  ```brevity
  term Pair(Integer, Integer)
  sum = (o Pair) -> …
  ```
- **Composite types stand:** `Integer | Text`, `List[Text]`, `Text?`. Only the raw tuple form is
  refused as a name's type.

## `as` a tuple shape (the user, 2026-12-16)

- **`x = two() as (Integer, Integer)` is refused.** A shape after `as` is no coercion, and it made a
  call's several values bindable to one name. A bind takes one value: `x = two()` fails ("'x'
  needs a type"); several values are taken apart, `a, b = two()`, the first alone explicitly,
  `a Integer, ... = two()`. Supersedes, in `every-name-is-typed-2026-12-08.md`, "A bind of several
  values as one is a tuple".
- **The refusal names the count, not the types** (the user, 2026-12-18): taking several values where
  one is wanted is an arity error. "'pair()' replies 2 values, and a bind takes one. Take them
  apart: 'a, b = …'" for an untyped bind (`'a, ... = …'` where the count varies: "1 or 2
  values"); "'pair()' replies 2 values, and this takes one value" for a typed bind and a named
  field. A reply with a name in it is shown as written (`replies v: Integer`).
- **Open:** a term's field typed by a raw shape (`term T(p: (Integer, Integer))`) still compiles;
  whether a formal definition's field may be so is `a-term-s-field-typed-by-a-tuple-shape`.

## A tuple is no term (the user, 2026-12-16)

A tuple fits no declared type but a function's shape: `p Point = (1, 2)` and `p Point = 1, 2` are
refused, as `x Integer | null = (1, 2)` is. A term is its own type
(`term-declares-a-value-type-2026-12-08.md`), so a value of one is constructed: `Point(1, 2)`.
This drops the coercion of a tuple into a term at a typed bind (slice 9 of
`types-implementation-plan-2026-04-27`).

## Why

`(o (Integer, Integer))` puts a tuple inside the tuple a param list already is, and aliases the
call's shape as a bound value of its own. That is what made `f((1, 2))` ambiguous: under
`plover-one-slot-tuple-2026-12-09.md`, "a tuple alone in a call's parens is its args", so
`sum((n, 2))` is `sum(n, 2)`, arity 2, while a param typed `(Integer, Integer)` asked for arity 1.
With no shape-typed param the rule has nothing to collide with: `sum((n, 2))` can only be a call
of two args.

## A name may hold a tuple (the user, 2026-12-16)

- **An untyped bind of a tuple stands:** `o = (n, a: "x")`, then `o.a`
  (`tuple-is-a-form-2026-12-07.md`, "A bind of one binds it"). What is refused is the ad hoc type
  written in tuple form, not a name holding a tuple.
- **It is how a function is overloaded:** an overload is a tuple of clauses
  (`overloads-are-tuples-2026-12-15.md`), bound as `fn = (f, g)` or `fn << g`, with no shape
  written as its type.
