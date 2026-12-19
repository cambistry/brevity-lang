---
created: 2026-12-19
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
