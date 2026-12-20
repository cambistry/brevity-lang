---
created: 2026-12-18
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-class-profile-s-bare-positional-type-is-read-as-a-param-name
---
# A class profile's bare positional type is read as a param's name

Found working `a-params-document-writes-an-optional-param-as-question-mark`; the same on `main`
(6810718d).

```brevity
use Thing = "./thing" as *(Integer, a: Integer) -> { get () -> (value: Integer) }
@go = () -> 1
```

Compiles; the params document shows `*(Anything, a: Integer)`: `Integer` is taken as a param
named `Integer`, of no type. In a function header the same is refused ("Param 'Integer' has the
name of a type in scope — a type name is reserved; rename the param").

Want: a profile's positional entry is read as a function header's is (a type name alone refused,
or the type of an unnamed param if a profile takes those: see how interface text writes
`get (Text) -> …`), the same on every path that reads a profile; a test.

## Done

A profile is read as an interface is: a positional entry of one word is its type, a param of no
name (an interface writes `get (Text) -> …`, and the params document already writes a profile's
positional params as their types alone). A header's `(Integer)` is still refused: a header names
its params.

- `src/parser.js` `parseCtorProfileParams`, which every profile goes through (a `use`, a coercion,
  a file header's dependency, a profile as a type): the entry becomes `{ name: null, type }`, then
  typed as any profile param is. `(start Integer)` reads as before.
- `src/type_tree.js`: a profile type renders a positional param of no name as its type alone. It
  rendered `name text`, so a param typed by a profile with a bare type (`k (Integer) -> *{ … }`)
  failed to parse on `main` too ("got KEYWORD 'null'").
- Tests: `services/dependency_injection.test.js`, the params document of `(Integer, a: Integer)`;
  `classes/actor_value.test.js`, `k(5)` through a param typed `(Integer) -> *{ x () -> (Integer) }`,
  replying 5, on js, erlang, rust and browser. The js project green (389 suites).

The ticket's spelling (`*(Integer, a: Integer) -> { … }`) doesn't parse on `main`; the current
one is `(Integer, a: Integer) -> *{ … }`.

### Probed

Compiled (js) on `main` 165220cf9 and the branch; the param form run on every target.

| shape | `main` | branch |
|---|---|---|
| `use Thing = "./thing" as (Integer, a: Integer) -> *{ … }` | a param named `Integer`, untyped; document `(Anything, a: Integer)` | an `Integer` param; document `(Integer, a: Integer)` |
| a coercion, `Raw as (Integer, a: Integer) -> *{ … }` | a param named `Integer`, untyped | an `Integer` param |
| a param typed `(Integer) -> *{ x () -> (Integer) }`, called `k(5)` | parse error | replies 5, js / erlang / rust / browser |
| `(Integr) -> *{ … }`, a misspelt type | compiles: a param named `Integr`, document `(Anything)` | `'Integr' is not a type` |
| `(start Integer)`, a named one | an `Integer` param | the same |

Not probed: a file header's dependency (a `*` header refuses DI; no other header form takes one).

## Accepted (2026-12-20)

With follow-up `a-profile-s-positional-param-s-type-isn-t-checked-at-the-call` (To Do).
