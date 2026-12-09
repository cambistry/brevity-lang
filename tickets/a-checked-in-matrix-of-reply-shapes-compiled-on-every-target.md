---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-checked-in-matrix-of-reply-shapes-compiled-on-every-target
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

## Done

On `t/a-checked-in-matrix-of-reply-shapes-compiled-on-every-target`. The four tickets it waited on
landed (2026-12-09).

- `__tests__/types/reply_shape_matrix.test.js`: 33 reads (each way a value is read, through each
  holder) × 5 forms (bare, named, the whole value, bound, typed) × 5 places (a handler, a private
  function, a class's function, a braced and an unbraced lambda local, which captures), compiled on
  the project's own target (`compileSource` alone compiles js: the test passes `BREVITY_TARGET`).
  815 shapes a target. Refusals listed with their error (`REFUSED`): a call of two values named or
  bound untyped, with today's messages (`a-call-of-several-values-taken-as-one-says-no-type`, To
  Do).
- `reduce` as a function's last line was refused at parse ("'reduce' must be assigned to a
  variable", src/parser.js), though `return reduce …` compiles; it's the function's value now, and
  a `reduce` whose value nothing uses is refused as an unused map is (src/unused_values.js). Tests
  in `keywords/reduce.test.js`.
- A rest param of any name: erlang bound it as `{Args_pos, Args_named}` and rust as `args`,
  whatever its name; each binds its own name now.
- A private function's rest param: rust had no type for it (an internal error), erlang read it as
  a named arg. Each binds the args whole, as a handler does.
- A lambda local capturing a rest param: erlang captured `Args` (unbound; it's held as its two
  parts) and rust didn't capture it (not in its type env). Erlang captures and restores the pair
  (`erlCapture`/`erlCaptureSource`, one place for all four capture sites); rust types a rest param
  as the Tuple it is, stored as a Value and read back as a BvObject.
- A lambda local calling a method on a param (`c.get()`): js and erlang's capture walks skipped
  what a `.call()` is called on, so the param wasn't captured (js: an error as it ran; erlang:
  unbound). Both walk it.
- Tests on every target: `functions/reply_untyped_names.test.js` (a rest param of any name, a
  private function's), `functions/forwarded_reply.test.js` (a lambda capturing a rest param, and a
  param holding an instance). The matrix has a rest param of another name as one more read.

### Probed

The matrix's shapes, on `main` (its test copied in) and the branch. "codegen" is the matrix as
checked in; "erlc" and "cargo" are the same shapes through `compileActor`, which runs the target's
compiler.

| Shapes | Target | `main` | Branch |
|---|---|---|---|
| `reduce` as the whole value (handler, private, class) | js, erlang, rust, codegen | refused at parse | compiles |
| an element of a rest param, either name, private function | rust, codegen | internal error (10) | compiles |
| a class-typed param, a call and its published param, in a lambda (both) | erlang, erlc | unbound `Bx` (20) | builds |
| an element of a rest param, in a private function or a lambda | erlang, erlc | unbound (15) | builds |
| an element of a rest param of another name, every place | erlang, erlc | unbound (25) | builds |
| every other shape | js, erlang, rust, browser, codegen | compiles | compiles |
| every shape (815) | erlang, erlc | 752 build (63 fail: the rows above) | 815 build |
| every shape, bare (165) | rust, cargo | not run (see below) | 165 build |
| a lambda capturing a rest param; a method call on a captured instance param | js, erlang, rust, browser, run | js errors, erlang and rust don't build | replies (tests) |

Not probed: rust through `cargo` on `main` (the scratch worktree had no cargo workspaces, so every
build failed for that reason alone), and rust `cargo` for the forms other than bare (815 builds,
over an hour). Js shapes weren't each run: a name never bound shows only as js runs. Filed:
`the-reply-shape-matrix-builds-through-each-target-s-compiler` (To Do).
