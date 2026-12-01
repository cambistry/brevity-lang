---
created: 2026-11-25
---
# Return types in the function header

Design: `notes/return-types-in-the-header-2026-11-25.md`. Supersedes the `!` body rules in `notes/mutation-suffix-2026-10-31.md`.

Want:

```brevity
@create! = (title Text, status Text) : Text { …; slug }
@point! = (at Integer) : self { row <- clamp(at, 0, last) } // explicit self
carryTo! = (i Integer) { if (board.at(i) == null) { return }; … }
```

- `(params) : Type` before `{` or `->`; the compiler checks every return point, the tail included.
- Tail implicit return in every function. A `!` function with no type returns `self`; a bare `return` is `return self`.
- `: self` is the only spelling of "returns its receiver". Constructors take no type. A typed zero-param function needs `()`.
- Parse rules for interface, function and structure return types are in the note.

Today: the `!` rules make a tail value an error and require `return self` on mixed paths; tests asserting those change.

## Decisions (2026-11-30)

In the note, "Settled (2026-11-30)": no type on a silent function; lambdas take the form;
clauses may return different types (the function's is their union); a bare `return` in a typed
`!` function is an error unless the type is `self`; `: self` on a function that doesn't write is
allowed and still checked as not writing; `: Text?` after `investigate-nullable-type-suffix`.

## Blocked

Waits on the user (asked 2026-12-01):
1. **Lineal bodies** (open in the note): where `: Type` goes in a lineal function. Leaning: not in
   this ticket; file `return-types-on-lineal-bodies` for it.
2. **A tail value in an untyped `!` function** (`bump! = { n <- 1; n }`): an error pointing at
   `: Type`, or discarded silently? Leaning: an error (silent discard is silent acceptance).

Done (WIP on `t/return-types-in-the-function-header`):
- Parser: `parseHeaderReturn` / `withHeaderReturn` (`src/parser.js`) read `(params) : Type` and
  `: self` after the params of `@f`, `f`, `#f` and lambdas (`parseFunctionLiteral` wraps
  `parseFunctionLiteralNode`, the header on a `lambdaHeaders` stack). The node gets
  `declaredReturn` (encoded to `declaredReturnEnc`: `TYPE_KEYS` in `src/parser_types.js`) or
  `returnsSelf`. `isParenFunctionStart` takes `) :` as a function. `tokens_accounted.test.js`
  anchors on the edited line.
- Rules: `settleDeclaredWriter` (`src/writer_body.js`), called by the parser's writer pass: a typed
  `!` function skips the writer rules, and a bare `return` in it is an error; an untyped or
  `: self` one keeps them, and `return v` in it is an error ("returns a value, so its header says
  its type").

State: js has 543 failures, almost all test scripts with an untyped `!` function that returns a
value (about 60 functions: `bump!`, `@ret!`, `fn!`, `@go!`, `@inc!`, …). Each needs its header
type (a named reply needs a structure type and a braced body).

Next:
- Codegen for a typed `!` function on js, erlang, rust: its body isn't settled, so it replies its
  tail / `return v` like a non-`!` function while still writing.
- Check every return point against the declared type (return shapes, `src/return_shapes.js`),
  tail included; the interface's `re` from the declared type.
- Errors: a type on a silent function; `: self` on a non-writing function settles as a writer
  body and is still checked as not writing.
- Migrate the test sources; tests for each rule; notes and docs.
