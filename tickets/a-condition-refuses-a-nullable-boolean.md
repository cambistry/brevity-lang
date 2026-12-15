---
created: 2026-12-15
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-condition-refuses-a-nullable-boolean
---
# A condition refuses a nullable Boolean

Design: `notes/boolean-conditions-2026-12-15.md` (decided 2026-12-15, the user's). Found reviewing
`typed-tree-bindings-and-one-typing-pass`, whose typer types `mine = i >= 0 and List.at(claimOwn, i)`
`Boolean | null`.

Today (`notes/nullable-reads-2026-12-04.md`, "Not judged"): a `T?` in a condition or an
`and`/`or` operand takes a null as it is, a `Boolean?` included, `null` read as false.

Want: in a condition (`if (c)`, `if c { … }`, `repeat while c { … }`, an `and`/`or`/`not` operand):
- a `Boolean` is its truth; a `T?` of a `T` not Boolean is a presence test, narrowing a name, as
  today;
- a `Boolean?` is a compile error naming the three ways out:
  "'f' may be null or false: write 'f == true', 'f ?? false' or 'f != null'";
- written in place and bound to a name first, alike (the check reads `ty`);
- `and`, `or` and `not` give a `Boolean` always.

```brevity
f = List.at(flags, i)            \ f Boolean?
if (f) { … }                     \ refused
if (f == true) { … }             \ compiles
if (f != null) { … }             \ compiles; f a Boolean inside
b = List.first(boxes)            \ b Box?
if (b) { return b.who() }        \ compiles, as today
```

Also:
- The bv board: its `Boolean?` conditions resolved, at least `kanban/bv/__main__.bv` 208, 240, 241,
  245 and 1349 (`List.at(claimOwn, i)`, `claimStale`, `claimBlocked`): `== true`. Built and
  `--print`ed on js, erlang and rust, the same as before.
- Every other such condition in the suite's sources and fixtures.
- `LANGUAGE_OVERVIEW.md` and `notes/nullable-reads-2026-12-04.md`'s "Not judged" pointing to the
  new note.
- Tests on every target: each condition form refusing a `Boolean?`, in place and bound; each way
  out compiling and running; a `T?` presence test and its narrowing unchanged; `and`/`or`/`not`
  replying a `Boolean`.

Open (the note's): `Anything` in a condition; `not f` of a `Boolean?` (the note leans to refused).
Settle each with a default and say which in Done, or ask.

Waits on `typed-tree-bindings-and-one-typing-pass` landing: the check reads each operand's `ty`.

## Decisions (defaults taken)

- **`Anything` in a condition** keeps the runtime reading (`null` and `false` both fail).
- **`not f` of a `Boolean?`** is refused, as the note leans: "'f' may be null or false: write
  'f != true', 'f == false' or 'f == null'".
- **A non-null value of a type not Boolean** (`Integer`, `Text`) in an `if` or `repeat while` is
  refused too, as the note's table has it ("compile error, as before"). It wasn't an error: `if (0)`
  compiled and read true on every target, and `if.test.js` tested that (`@zeroTruthy`, now a
  compile-error case). "A condition takes a Boolean, or a value that may be null: 'n' is 'Integer'".
- The first two are recorded in the note's Open section, for the user to confirm; the third is the note's own rule.

## Done

- `src/validate.js` `checkConditions`, right after the typing pass: every `if`, `repeat while` and
  `and`/`or`/`not` operand judged by its `ty`, inner first. It replaces the `argTypeOf` check of
  `and`/`or`/`not` operands. Messages name the value (`'f'`, `'List.at(…)'`, shared `shownExpr`
  from `src/type_value_reads.js`) and its line.
- `and`/`or` give a Boolean: the typer types them `Boolean` (`src/typing.js` `ifValue`), and a
  presence-test operand that is their value is lowered to `!= null`. Before, `i > 0 and t` replied
  `t` itself.
- Rust: a `??` as a condition (`if (f ?? false)`) didn't build ("expected bool, found Value");
  read by `bv_truthy()` now (`genRustCondition`).
- The board: `__main__.bv` 240, 241, 245 and `view/print.bv` 90 resolved with `== true` (208 and
  1349 were already). `--print` of the whole board, a copy of this station's `.kanban`, the same
  as main's on js, erlang and rust (1066 lines each).
- Tests: `__tests__/keywords/boolean_conditions.test.js`, on js, erlang and rust: each way out
  running, a `Text?` presence test narrowing (an empty Text present), `and`/`or`/`not` replying a
  Boolean; each condition form refusing a `Boolean?`, in place and bound, a param's and `not`'s.
  `if.test.js`'s `if (a + b)` (an Integer condition in a parsing test) is `if (a < b)`, same reply.
  Two typing tests take `== true`.
- Docs: `LANGUAGE_OVERVIEW.md` "Conditions"; `nullable-reads-2026-12-04.md` "Not judged" points to
  the new note.
- Filed `the-board-crashes-printing-a-kanban-with-no-lists` (Inbox): found printing the board from
  a worktree; main does it too.

### Probed

Compile matrix (front end; main beside the branch):

| Shape | main | branch |
|---|---|---|
| `if (f)`, `f` a bound `Boolean?`, value `if` | ok | refused, named |
| `if (List.at(xs, i))` in place | ok | refused, `'List.at(…)'` |
| guard `if f { return 1 }` | ok | refused |
| `repeat while List.at(xs, i)` | ok | refused |
| `and` / `or` / `not` operand `Boolean?` | ok | refused (`not`: its own ways out) |
| a `Boolean?` param, a `*Boolean?` cell, in a class's function, in a lambda | ok | refused |
| `if (n)` Integer, `if (t)` Text | ok | refused |
| `and`/`or`/`not` of a `Text?` | ok | ok, a Boolean |
| `if (a)` of `Anything` | ok | ok |
| `== true`, `?? false` | ok | ok |

Run (one script, each step's posts compared; `== true` at handler, class function and lambda,
`?? false` in a class function and a lambda, `!= null` guard with narrowing, `repeat while`, a
`*Boolean?` file cell, `Text?` presence at handler and in a lambda, `and`, `not`; indexes 0, 1,
out of range):

| | js | erlang | rust |
|---|---|---|---|
| main / branch | same | same | main doesn't build (`?? false` in a condition); branch builds, replies as js |

Not probed: the browser target (its suite runs the new test file through the same front end).
