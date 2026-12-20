---
created: 2026-12-19
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-constructor-is-a-function-returning-an-actor
---
# A constructor is a function returning an actor

`notes/a-constructor-is-a-function-returning-an-actor-2026-12-19.md` (the user, 2026-12-19).

```brevity
C = (seed Integer) -> *{ @get = { seed } }
D = (seed Integer) -> actor { @get = { seed } }
E = () -> *{ @get = { 1 } }
F = (n Integer) -> {
  start = n * 2
  *{ @get = { start } }
}
S = *{ @get = { 7 } }

@go = { C(3).get() + D(4).get() + E().get() + F(5).get() + S.get() }
```

Found 2026-12-19 on `main` e3078268f: only `C = *(n Integer) -> { … }` compiles.
`(n Integer) -> actor { … }` stops at `{` ("Expected a line break or ';' after a statement"),
`(n Integer) -> *{ … }` at `*` ("Unexpected token in expression"), and an actor literal in a
function body as `actor`'s.

## Order

Before `a-port-constructor`: `port { … }` is an expression of the same kind, made where it's
evaluated and closing over the call.

## Work

- `*{ … }` is `actor { … }`, an expression: evaluating it makes an actor. Bound at file level, a
  singleton; `S()` is an error.
- A function that returns a new actor is a constructor, a class with its family checks (`C::x`,
  `k C`) and service document: the body directly (`(p) -> *{ … }`), or a block body's value.
- Each evaluation makes a new actor; the literal reads the call's params and locals.
- `()` or a single-token param before `->`; a bare `-> *{ … }` is a parse error.
- `^` composition as today, respelled: `C = (n Integer) -> *{ … } ^ { … }` (the class block),
  `D = C ^ (k Integer) -> *{ super(k) }`, `T = actor { … } ^ () -> *{ … }`.
- The type notation: `k (seed Integer) -> *{ get () -> (Integer) }`.
- `*(…) { … }`, `*(…) -> { … }` and `C = *{ … }` as a constructor are not forms. Respell every one
  in `src`, tests, fixtures, `LANGUAGE_OVERVIEW.md` and `LANGUAGE_FEATURES.md`.
- The lineal header (`*`, params, `*`) stays.
- Open in the note: whether the arrow may be left out (`(n Integer) *{ … }`); overload clauses.

Test (js, erlang, rust, browser): the script above; two `C(3)` being two actors; a block body's
actor reading a local; `S()` and `-> *{ … }` refused; a subclass over a constructor with a class
block.

## Done

Parser (src/parser.js):

- `constructorFnAt` / `parseConstructorFn`: `(params) -> *{ … }`, `(params) -> actor { … }`, and a
  block body whose last statement is an actor literal. The block's statements before the literal
  are parsed as the actor's body and merged ahead of the literal's members, so the literal reads
  them as it reads the params. The same parse serves a named class, `@C =`, `C << …`, `new =`, a
  `^` layer and a file's header (`( deps ) -> *{ body }`; a file's block body is refused). Its
  arrow left out (`(n Integer) *{ … }`) gives "Expected '->' or '-->' after the params".
- `*{ … }` is `actor { … }` (`isSingletonStart`): bound, a singleton; heading a chain, its head
  (`T = *{ … } ^ () -> *{ … }`). After `^`, `*{ … }` is still the layer of instance members over
  the parents' constructor (src/super_calls.js); `^ () -> *{ … }` is a constructor of its own.
- A constructor profile is `(params) -> *{ iface }` (`->`, `=>`, `~>`) in `ctorProfileAhead` /
  `parseCtorProfileParams`; the interface notation reads it (src/parser_interface.js); the params
  document (index.js) and `renderType` (src/type_tree.js) write it.
- Removed: `*(…) -> { … }`, `*(…) { … }`, `C = *{ … }` / `@C = *{ … }` as constructors, the file's
  `*{ body }` and braced `*( … ) -> { … }` headers, and the old profile. Each fails as an ordinary
  parse error. The lineal `*(params) -->` stays.
- `S()` of a singleton: "'S' is an actor, made where it's bound: it isn't a function, so it isn't
  called" (`checkSingletonCalls`, src/validate.js), where `main` said "No type for this
  FunctionCallExpr".

Respelled mechanically (meaning kept: `C = *{` became `C = () -> *{`): about 1,700 sites in
`__tests__`, fixtures, `kanban/bv` and `kanban/speculative`, the docs (`LANGUAGE_OVERVIEW.md`,
`docs/`, `agent-resources/`, `README.md`, `USAGE.md`), `.claude/commands/review.md`, and src's
comments and messages. `notes/` is left as written. Tests that asserted the old rule
(`star.test.js`: `(n) -> *{ … }` refused) now assert the decision.

Test: `__tests__/classes/constructor_function.test.js` (js, erlang, rust, browser): the ticket's
script (25), two `K(1)` being two actors (21), a subclass over a constructor with a class block (5);
`S()`, `C = -> *{ … }` and `C = *(n Integer) -> { … }` refused.

Not done: a constructor profile as a param's type (`k (n Integer) -> *{ get () -> (Integer) }`)
is refused here as on `main` ("A constructor profile can't be a type here"): that's
`a-constructor-profile-or-interface-as-a-param-s-type` (Plan). The note's open items (leaving the
arrow out, overload clauses' spelling) stay open; `C << (t Text) -> *{ … }` is the clause today.

### Probed

| Shape | `main` (bc61bdc3) | branch js / erlang / rust |
|---|---|---|
| `C = (seed Integer) -> *{ … }`, `-> actor { … }`, `() -> *{ … }` | parse errors | 25 with the rest (test) |
| block body `(n) -> { start = n * 2; *{ @get = { start } } }` | parse error | runs, reads `start` |
| `@P = (n) -> { twice = …; *{ … } }`, public | parse error | runs (11 with the next two) |
| `T = *{ … } ^ () -> *{ … }` | parse error | runs |
| `new = (k Integer) -> *{ … }` in `M = actor { … }` | parse error | runs |
| `C << (t Text) -> { len = …; *{ … } }`, overload clause with a block body | parse error | runs (`C(3)`, `C("abcd")`: 7) |
| `S = *{ … }`, then `S.get()` | a class (`S()` was its call) | a singleton, 7 |
| `S()` | (a class's call) | refused, named |
| `B = (n) -> *{ … } ^ { made *Integer = 0 }`, `Sub = B ^ (k) -> *{ super(k + 1) }` | parse errors | 5 |
| `k (n Integer) -> *{ … }` as a param's type | refused (old spelling) | refused the same: filed ticket |
| `@P(2).get() + C("abcd").get()` (both with constructor locals) | no type (old spelling) | the same: filed `a-sum-of-a-public-class-s-call-and-an-overload-clause-s-call-has-no-type` |
| every respelled test | | full js green (9,339); the full suite not yet run |

## Note from review (2026-12-19, accepted)

- Follow-up: `an-actor-literal-after-an-arrow-in-a-local-function-an-arg-a-return-or-an-if-doesn-t-parse` (Queued).
- The file header was respelled by the same pattern, not decided in the note: a whole-file
  `*{ … }` became `() -> *{ … }`, `*( n Integer ) -> { … }` became `( n Integer ) -> *{ … }`, a
  file's block body is refused. Raised with the user; not yet confirmed.
- Landing: nine accepted branches add old-spelling constructors in their new tests, and this
  branch's 213 files will conflict with many others. Land it after the other accepted tickets,
  its respell rerun over what landed.
