# An overload is a tuple of clauses — 2026-12-15

With the user (ticket `overload-with-fn-lambda1-lambda2`). The direction and the paren syntax are
the user's; the rest was worked through and stands unless the user says otherwise. Not
implemented. Supersedes, in `clause-lists-2026-11-25.md` and `pipe-and-clause-lists-settled-2026-11-26.md`:
- the clause list as a List literal (`[ … ]`), and a List of functions being callable
  (`[&fn1, &fn2](args)`, the element-type check);
- `[]` as the typed empty clause list;
- "The clauses of a list take the same number of arguments" (in Stage B below).

The semantics those notes give stand: tried in order, first match answers, no match is
`unhandled`, `return unhandled` declines (`return-unhandled-2026-12-04.md`), a literal head is a
value the clause matches (`values-in-params-2026-12-04.md`), `|>` as settled.

## Why a tuple

`fn = (x Integer) -> …` then `fn << …`: a List would make a function a different thing
once its second clause arrives, since `[f]` is a List and not `f`. A one-slot tuple is its value
(`plover-one-slot-tuple-2026-12-09.md`), so `(f)` is `f`: a function is its own one-clause overload,
`fn << g` makes `(f, g)`, and the empty overload is `()`. Nothing changes kind. A shape also keeps
what dispatch needs, each clause's profile in order, which `List[union]` loses.

`[ … ]` is then always a List, and `( … )` the tuple a call already takes.

## The form

```brevity
val |> (
  0 -> "zero"
  (n Integer) -> "n"
  (s Text) -> "text"
  else -> "other"
)
```

- **A clause group is a paren group whose entries are clauses,** one per line, or comma-separated
  on one line. A line that is a lambda (`(n Integer) -> …`) is a clause with a typed head: the same
  function either way.
- **A group of one clause is that function:** `("a" -> 1)` is the lambda.
- **The arrow-params rule stands:** several bare heads (`0, y -> y`) only as a whole line of a
  multi-line group; on one line, `((0, y) -> y, else -> 0)`.
- **`()` is a value wherever a value stands** (the user, 2026-12-15): the empty tuple, which is
  the empty overload; calling it is `unhandled`. The typed empty overload is
  `f (Integer) -> (Text) = ()`, and `Function()` stays beside it. `() |> fn` is `fn(())`, which is
  `fn()` (a tuple alone in a call's parens is its args): with `fn = () -> "winning"`, `"winning"`.
  - **Refined (the user, 2026-12-16): `()` is not a value but a zero-length value holder,** the
    empty tuple. It stands where a tuple stands (a bind, a reply, a call's args, the empty
    overload), not where only a value may: a List's elements are values, never a tuple, so
    `[(), ()]` is refused, as `[(1, 2)]` is.
  - **A call that can never match is a compile error** (the user, 2026-12-16, accepting the
    branch): a local or file-level `f = ()` with no clause ever added (`f << …`), called by name.
    An op's empty overload (`@f = ()`) still answers a call `unhandled`, and a call inside a
    function that matches no clause fails as any overload's does.
- **The term is "overload"** in errors and docs (the user, 2026-12-15).
- **A List of functions is data.** `[&f, &g]` is a List; calling it is a type error, as calling
  any non-function is.

## Entries

- **Every entry is a function with its own profile.** A lambda or `&g` has its declared profile.
- **`else` takes any args, of any arity, or none:** `(..._) -> v`, binding nothing. A keyword for
  a clause that can already be written, as `else` in `if` is. It comes last. The overload's
  profile then includes `(...Anything)`: no call to it is wrong by type or count, and its reply is
  the union of its clauses'.
- ~~A bare value entry is a clause of profile `()`.~~ **Superseded (the user, 2026-12-17): an
  overload holds only functions** (clauses, pattern matchers). A value among a group's entries
  makes it a tuple, `((x Integer) -> "success", "failure")`, which isn't called; beside a pattern
  it's an error. A no-arg clause is `() -> v`.
- **The fallback is `else -> …`** (the user, 2026-12-17). `_ -> …` takes one arg of any type;
  `... -> { … }` any args, as `else` does.

  ```brevity
  fn = (
    (x Integer) -> "success"
    else -> "failure"
  )
  ```

  `fn(5)` is `"success"`; `fn()` and `fn("a")` are `"failure"`. With `"failure"` bare in place of
  the `else` clause, the group is a tuple (above, "Entries").
- **Calling a value with args stays an error** everywhere outside this: `count(5)` on an Integer
  `count` is refused. The any-arity reading (a value ignores its args, the constant function) was
  weighed and set aside: it silently accepts a call of a non-function, at every call site and on
  the wire, and exempts function values anyway.
- **Mixed profiles in one group,** as `<<` already allows (Stage B).
- **An untyped `[]` or `List[Anything]` is never called:** its reply would be `Anything`.
- **One that reads its function's names is a closure** (the user, 2026-12-18, option A of
  `an-overload-that-reads-its-function-s-names-is-no-value`): as a lambda does, it captures them
  where it's bound, each in a cell of the actor's that its clauses read, and is a value like any
  overload, its address the lifted function's: bound, passed, replied. A capture is not a write:
  the function binding it needs no `!` or `.`. Only called where it's bound, it takes the names as
  leading args instead, as it always has. Its captures are a lambda's: one slot per closure on the
  actor (`closures-from-one-site-share-their-captures`).

## Tuples of functions as values

- **Calling a tuple tries its function slots in order; destructuring reads them as data.**
  `h = (&f, &g); h(1)` dispatches, `onOk, onErr = handlers()` still destructures. One reading per
  use, no type-dependent parse.
- **Spread:** `a-tuple-alone-in-a-call-s-parens-is-its-args` makes `apply((&f, &g))` mean
  `apply(&f, &g)`. It applies to a literal only: `apply(h)` passes one value. An overload literal as
  a call's sole arg is bound first.
- **Named slots are an actor's shape, not a value's.** In Plover, `to` walks named parts and `op`
  picks a named method and calls it: a shape-typed slot is a part, a function-typed slot a method,
  and a positional part an overload. A tuple has no address (`tuple-is-a-form-2026-12-07.md`), so a
  named tuple of functions is an actor's type, never a by-value tuple; `(a: f, b: g)` as a value is
  refused.

## Building it

**Stage A: the syntax, meaning unchanged.**
- The `(` branch of primary-expression parsing takes clauses (`clauseAhead`, `parseClause`) and
  hands them to `lowerClauseList`, as the `[` branch does today; that branch loses its clauses.
  A multi-line paren group fails to parse today (`Unexpected token in expression: NEWLINE`), and a
  line with `->` at its depth in parens is today only a lambda or its params, which mean the same
  function as a clause: no form that parses changes meaning.
- `|>` unchanged (the group lowers to the same `Function`). `= ()` for the typed empty form.
- Migrated in one piece: `__tests__/functions/clause_lists.test.js`, the `|> [` uses in
  `__tests__`, the `= []` empty overloads, `__tests__/functions/overload.md`,
  `__tests__/classes/index.md`, `kanban/speculative/board.bv` and its README.
- Generated code identical to `main`'s over the migrated tests.

**Stage B: the semantics.**
1. A clause group lowers to a hidden named overload (`fn = c1; fn << c2 …`), not one `if` chain of
   fixed arity: mixed arities and types. Every target already dispatches an overload by arity and
   type. Mixed types in one process need a runtime test of a value's type, which the
   `typed-tree-*-values-describe-themselves` tickets supply; at a message boundary the `ty` tags
   already carry it.
2. `else` as `(..._)`: an any-arity clause after fixed ones, on every target (the decline to a rest
   param, open in `return-unhandled-2026-12-04.md`).
3. A bare value entry lowers to `() -> v`.
4. An overload value's type: an ordered shape of profiles, `((Integer) -> Text, (Text) -> Text)`.
   A call through it typed by the first clause its arg types fit, a union when they're a union or
   `Anything`; assignable to a function-typed param when a clause takes its args; the wire's `%f`
   tag carries the list of profiles. Today `&fn` of an overload is typed by its first clause alone
   (`["%f", { args: ["Integer"], re: ["Text"] }]`), and a call through it with a Text compiles
   unchecked.
5. Calling a tuple of function values, `h(1)` above.

## Found on `main` (scratch compiles)

Each an internal error, `No type for this FunctionCallExpr`, not a result or a real error:
- a clause list whose clauses differ in param type, `[(x Integer) -> …; (x Text) -> …]`, called
  (even into a typed bind);
- `fn = [&f, &g]` called;
- a bare value entry in a list outside a `|>`.

Stage A turns the second and third into ordinary errors; Stage B's 1 and 4 make the first work.

## Open

- A condition head (`(t > 5) -> 3`) takes the group's one arity and ignores its input; with mixed
  arities there is none. Allowed only where every clause has the same arity (always so under `|>`)?
- What an actor's positional clauses answer: the actor called as itself, or the passthrough of
  `return-unhandled-2026-12-04.md` (a responder that declines, one chained after it taking the
  message).
- Whether `to` and a chain prefix are one thing (`{ to: "&:kid", op: … }` against
  `["kid", …]`), which ties this to `$tap` (`plover-call-objects-and-tap-2026-12-15.md`).
- Destructuring a named overload into its clauses (`a, b = fn`): refused, or allowed.
