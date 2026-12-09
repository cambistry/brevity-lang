---
created: 2026-12-09
---
# A checked-in matrix of reply shapes, compiled on every target

Follow-up of `no-type-is-a-compile-error-everywhere` (2026-12-09).

Today: the check that every reply's value is typed meets every reply in the language, and the
typing behind it is spread over several typers (`valueTypeOf`, `inferType`, each target's own
env). That ticket went back from review four times, each for a valid shape the suite didn't have:
a rest param's element, a published constructor param, `reduce`, a lambda local's captured name.
Each round was found by a throwaway probe script (the worker's 178 shapes, the review's 60), and
each script lacked the next round's axis.

Want: the matrix as a test in the suite, generated, compiled (not run) on js, erlang and rust:

- each way a value is read: a literal, a cell, a published param, a call (own, public, on an
  instance, a lambda local, a function value), an element, `List.first`/`size`, a field of a term
  and of anything, a keyword value (`reduce`, `over`, `once`, an `if`);
- through each holder: an untyped bind at file level and in a body, a typed name, a param (of a
  class, a List, a term, `Anything`, `Actor`, a rest param), a cell, a captured name;
- each written bare (`return v`), named (`return k: v`), as a function's whole value (`{ v }`) and
  bound first;
- each in a handler, a private function, a class's function, and a lambda local (unbraced and
  braced `return`).

A shape that should be refused is listed with its error; every other compiles. A new axis is one
line. The lists in that ticket's Answered sections and reviews are the start.

## Blocked (2026-12-09)

Waits on tickets, each a bug the matrix found that it compiles red without:
- `fix-erlang-a-lambda-local-s-braced-reply-of-a-captured-name-is-an-internal-error` (in Review):
  erlang, a braced lambda's reply of a captured name, and a lambda's forward of an own call of two
  values (30 shapes).
- `a-lambda-local-replying-a-call-of-several-values-on-an-instance` (Queued): js, erlang, browser.
- `erlang-a-class-reading-an-instance-s-cell-is-unsupported` (Queued): erlang, 10 shapes.
- `rust-a-lambda-reading-a-field-of-a-term-is-unsupported` (Queued): rust, 12 shapes.

Done, on `t/a-checked-in-matrix-of-reply-shapes-compiled-on-every-target` (`WIP:` commit):
- `__tests__/types/reply_shape_matrix.test.js`: 32 reads (each way a value is read, through each
  holder) × 5 forms (bare, named, the whole value, bound, typed) × 5 places (a handler, a private
  function, a class's function, a braced and an unbraced lambda local, which captures), compiled on
  the project's own target (`compileSource` alone compiles js: the test passes `BREVITY_TARGET`).
  Refusals listed with their error (`REFUSED`): a call of two values named or bound untyped, with
  today's messages (`a-call-of-several-values-taken-as-one-says-no-type`, To Do).
- Found and fixed: `reduce` as a function's last line was refused at parse ("'reduce' must be
  assigned to a variable", src/parser.js), though `return reduce …` compiles; it's the function's
  value now, and a `reduce` whose value nothing uses is refused as an unused map is
  (src/unused_values.js). Tests in `keywords/reduce.test.js`.

Next, once they land: rebase onto `main`, run the matrix on js, erlang, rust and browser
(`--selectProjects js erlang rust browser --testPathPattern=types/reply_shape_matrix`), expect
green; then the full suite and `review.mjs`.
