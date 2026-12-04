---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/0aff1572f558527eefc30e884b5de5d88b6d6233
---
# lineal and function/constructor rework

Brief:

Introduced the --> operator, which opens a lineal body, closed only by an explicit end#name statement, or by the end of file

The lambda arrow is now REQUIRED for ALL functions and constructors that take arguments.

Delimited Changes
-----------------

fn = () -> {}
fn = {}
fn = single_arg -> expression
fn = single_arg -> {}
fn = () {} \ NOW A COMPILER ERROR. Must use ->.

ctor = *() -> {}
ctor = *{}
ctor = *() {} \ compiler error

Lineal Forms
------------

(
  param
  param
) -->
lineal body

(params) -->
lineal_body

(
  param
  param
) -> 
single-expression-tail

(
  param
  param
) -> {
 body
}

single_arg -->
lineal_body

*(
  params
) -->
lineal_body

*(
  params
) -> 
single_expression \ not sure how much use this is!

*(
  params
) -> {
  body
}

*() --->
lineal_body

*()
--->
lineal_body

*() -> single_expression

*() -> { body }

*{ body }

No function or constructor header syntax or *{} or {} at the beginning of a file is implicitly an actor body (not a constructor), as at present.


## Decisions (2026-12-02, the user)

- **Every `(params)` body takes an arrow,** wherever a function is written: definitions, methods,
  constructors, a trailing lambda (`over(xs) (x) -> { … }`), a `sub` callback
  (`sub c, (v Integer) -> { … }`). `(…) { … }` and `*(…) { … }` are compile errors. `|v| { … }`
  is unchanged. A no-param body stays `{ … }` / `*{ … }`.
- **`-->` is the only lineal body.** The `*` / params / `*` constructor header, the lineal
  function (`name`, `=`, body, `.`), and the `.` / bare `end` closers go, failing as ordinary
  parse errors. `**` singletons stay.
- **`*() --->` in the brief is `-->`** (a typo).
- **Closing:** `end#name`, the name the binding's, or the end of the file, which closes every
  lineal body still open; inner bodies close first. A `-->` needs a binding to name it
  (`f = … -->`, `@f = … -->`, `C = *(…) -->`); an unbound lambda uses `->`.
- **Return type before the arrow:** `(a) : Integer -> { … }`, `(a) : Integer -> a + 1`,
  `(a) : Integer -->`.
- **The file's own body** (no header, or a bare `*{}` / `{}` at the start) is unchanged.
- **kanban/bv:** this ticket adds the arrows there mechanically, nothing else; the other
  station's board.bv work rebases onto it.
- **The lineal function goes too** (`@get` / `=` / [params / `=`] / body to a blank line; in 118
  test files). Each is rewritten as params in parens, one per line without commas, then `-->`,
  the body, and `end#get`:
  ```
  @get = (
    param
    param
  ) -->
    body
  end#get
  ```
- **Closers name the binding as written:** `end@get` (or `end#@get`) for `@get`, `end#helper` for
  `#helper`, `end#parse` for `parse`; a silent name's dot is left off. A spaced form
  (`end @get`, `end(get)`) is for `lineal-closer-with-a-space`.
- **`**` goes too.** A lineal actor body opens with `-->`, as any lineal body: `actor -->` for an
  inline singleton (`@Lineal = actor -->` … `end@Lineal`), and `^ -->` for a class's singleton
  layer (`C = *(…) -> { … } ^ -->` … `end#C`). `actor` and `^` are synonyms there; the prefix
  `= ^ -->` comes with `synonym-of-actor` (`= ^ { }`), not built yet.
