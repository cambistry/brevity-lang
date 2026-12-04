---
created: 2026-11-25
commit: https://github.com/cambistry/brevity-lang/commit/8476a69ecb20d8a436dafbb70f891d46c6f94946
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

## Decisions (2026-12-01, the user)

- **Lineal bodies** take no return type in this ticket: `return-types-on-lineal-bodies` decides
  the spelling.
- **A tail value in an untyped `!` function** is an error pointing at the type: "'bump!' returns
  self, so a final value is discarded: declare its type, '(…) : T', to return it".

## Done so far (WIP on `t/return-types-in-the-function-header`)

- Parser: `parseHeaderReturn` / `withHeaderReturn` (`src/parser.js`) read `(params) : Type` and
  `: self` for `@f`, `f`, `#f` and lambdas (`lambdaHeaders`); `declaredReturn` → `declaredReturnEnc`
  (`TYPE_KEYS`, `src/parser_types.js`), or `returnsSelf`. `isParenFunctionStart` takes `) :`.
- Rules: `settleDeclaredWriter` (`src/writer_body.js`): a typed `!` function skips the writer rules
  and refuses a bare `return`; an untyped one refuses `return v`.
- State: js had 543 failures, test scripts with untyped `!` functions returning a value (~60).

Next: the tail-value error's message; codegen for typed `!` functions on js, erlang, rust; checking
every return point against the type; the silent-function error; migrate the test sources; tests;
notes and docs.

## Decisions (2026-12-01, the user, later)

- A named return's type takes the colon: `: (ack: Text)`.
- A header type is for a reply that can't be inferred: an untyped `!` function keeps returning a
  value with `return v` (its type inferred), a value and self included; tests use the header only
  where the reply can't be inferred. The "returns a value, so its header says its type" error is
  dropped, and with it the migration of the test suite.
