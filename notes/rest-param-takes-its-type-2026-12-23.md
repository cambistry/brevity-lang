# A rest param takes its type (2026-12-23)

The user, 2026-12-23, in review of `no-tuple-in-the-typer-codegen-runtimes-or-wire`: an untyped
rest param "seems like a gaping hole in our system". Supersedes, in `tuple-is-no-type-2026-12-23.md`,
"A rest param `(...xs)` is a tuple of its caller's args" and the rest param in "A List conversion
is explicit"; in `list-spread-and-gather-2026-12-23.md`, "A rest param likewise" as it reads for an
untyped one. A destructure's untyped rest is unchanged.

## Decision

- **A rest param is typed by what it gathers into.** `(...xs)` with no type is a compile error,
  asking for its type: `A rest param takes its type: '...xs List'`. It holds wherever a param list
  stands: a handler, a private function, a lambda, a class's function, a constructor.
- **A destructure's rest stays untyped:** `...t = v`, `a, :k, ...more = two()`. Its source types
  it, where it's written, so every slot it holds is typed there.
- **The typed rest, `(first, ...rest List)`, is `list-spread-and-gather-2026-12-23.md`'s
  gathering.** Until gathering is built, a typed rest param is refused too: no rest param compiles.
- **An `else` clause takes whatever comes**, as before: the compiler writes it as a rest of no
  type (`src/clause_lists.js`), which types no slot and is never read.

## Why

A rest param is the one tuple whose slots nothing in its source types: a destructure's rest is
typed by its source, statically, but a param's rest only by each caller. Covering that took
machinery that typed per call and still left gaps:

- the call's args substituted for the rest's run, for a call in this actor only;
- its binding carrying a run of `Anything`, the one binding with no type of its own;
- a remote caller seeing `Anything` (`@all = (...ys) -> { return ys }` documented
  `args: ["Anything"], re: ["Anything"]`);
- a rest passed on to a function of fixed params refused, unlike a held tuple: `g = (...xs) ->
  f(xs)` failed where `...t = (1, k: "a")` then `f(t)` compiles.

A rest typed `List` has no such gap: its type is the List's, whatever the caller sends, and the
caller's args are checked against its element type.

## What stays

The run (`['%many', T]`) keeps its other readers, which are no rest's: a remote reply of no type
known here held whole (`src/as_check.js`), a DOM document's `data` arg, rust's temp for a guarded
call. Overload picking still lets a clause with a rest (an `else`) take any number of args.
