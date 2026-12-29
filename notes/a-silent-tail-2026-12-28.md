# A body ending on a silent call is silent (2026-12-28)

Extends `silent-dot-suffix-2026-10-30.md` ("a silent body requires `fn.`") and
`what-a-bind-evaluates-to-2026-12-06.md` (a body's value is its last line). Settled in the review of
`ty-is-the-one-type-field`, built in `a-body-s-trailing-statement-as-its-value-is-decided-once`.
Supersedes `map-and-collection-literals-2026-12-26.md`'s "an empty body is never braces" (7 below).

## Decision

1. **A body's value is decided once, in the front end.** A call written last as a statement
   (`{ log.(x)...; r.f() }`) is the body's value: the front end makes it the body's
   `ImplicitReturn` (src/type_infer.js `lowerBodyValues`). A body that ends on a statement with
   no value (a write, a subscription, an `over`, a lone `if`) replies `()`, the empty tuple; one
   that ends on a silent call replies nothing at all (2, 3). A write the front end lowers to a call
   (an entry's, `c[k] <- v`, `self[k] <- v`, `ds[k] <- d`, and a Dir view's write-back) is marked a
   write where it's lowered, and stays one. No target decides it again.
2. **A silent call is never a value**, wherever it's written last: a call of a silent name
   (`g.()`, `g...`, `s.push...`), a launch of an own silent function, or a call through a
   signature with no reply (`k: () => .`, called `k()`; a dependency's `write (Text) => .`).
   The parser's `ImplicitReturn` of one as a lambda's last line is restated as the statement it
   is.
3. **A function ending on a silent call is silent.** It replies nothing at all: it is typed
   with no reply, `['%f', { writes: true }]`, the form a `.` function's signature and a
   document's silent function already take. That replaces the `[]` (an empty reply) such a
   function was typed with, and the `[]` a call through a signature with no reply gave a tail.
4. **So its name says so.** A named one (an actor's function, a local function, a lambda bound
   to a name) ending on a silent call is refused unless its name ends in `.`:
   `'@f' ends on a silent call, so it replies nothing: name it '@f.'`. An inline lambda has no
   name: one ending on a silent call (`(s) -> { s.dismiss... }`) is typed silent. So is one
   given to a silent slot (`push.: () -> { … }`), whatever its body.
   A launch written last (`b.b!()...`, a writer launched) is a silent call too: no value comes
   back from it.
5. **A writer isn't caught by it.** A `!` function replies itself after its last line, so its
   body never ends on the silent call: `@f! = { g... }` stays a writer.
6. **A body whose paths mix a reply with a silent end is refused.** `()` or a value on one path
   and a silent call ending another
   (`@go = (c Boolean) -> { b = Box(); if (c) { return 1 }; b.q... }`) has no name to take:
   neither `@go`, which replies, nor `@go.`, which never does. Its own message says so. A lone
   `if` whose branch ends silent (`if (c) { b.q... }`) mixes a silent path with `()` under `@go`;
   as `@go.`, every path is silent, and it compiles.
7. **Empty braces where a body stands are an empty body.** An empty Map needs a type, and a body
   gives it none: `() -> {}`, `@go = {}` and braces holding only blank lines and comments
   (`() -> { \\ empty \\ }`) reply `()`, as `() -> ()` does. `() -> ()` is the spelling the
   docs write; `() -> {}` means the same. Under a silent name (`fire. = {}`), and as an
   event handler (`onclick={ }`), they are an empty silent body. Where a declared reply types them
   (`@m = () : Map[Text, Integer] -> {}`) or `as` does (`() -> {} as Map[K, V]`), they are that
   empty Map. As a value (`x = {}`), they are the empty Map, refused untyped.
8. **A lone `if` written last is no value.** An `if` with no `else` gives the body `()` whether
   its branch runs or not: `@go = { if (false) {} }` replies `()`, its empty block warned of;
   `@go = (c Boolean) -> { if (c) { x = 1 } }` and `() -> { if (false) 123 }` reply `()`, the
   branch's value no reply of the body's. Only an `if` with an `else` written last is the body's
   value. An empty block stays refused where a value is wanted (`x = if (c) {}`).
   - The unused-value check (`'123' is a value, and nothing uses it`) leaves that lone `if` alone
     (a default, asked and unanswered); a lone `if` with a value elsewhere (`if (c) 123; return 1`)
     stays refused. Open: refuse both, or exempt both.
   - **A `return` in it replies on that path** (the user, 2026-12-28): `(c Boolean) -> { if (c)
     { return 1 } }` replies `1`, or `()` falling through. The lone `if` stands as a guard does,
     the body's end after it: lowered so, the empty reply written in after it
     (src/type_infer.js lowerBodyValues), and typed so (`(Integer) | ()`). This replaces the `null`
     the first reading gave a tail `if` that falls through (2026-12-23).
   - **A lambda's body ends as a function's:** `(k Boolean) -> { if (k) { 5 } }` replies `()`.
   - **An `else if` chain with no final `else` is a lone `if`:** `{ if (c) { return 1 } else if
     (n == 1) { return 2 } }` replies its returns, or `()` falling through.
   - **A declared reply its body doesn't give is refused** (the user, 2026-12-28): `() : Integer |
     null -> { if (c) { 5 } }` ends on a lone `if`, which gives no value; the message says to add
     an `else`, or a `return`. A declared reply holding `()` admits it.

9. **A function replying `()` serves only where no value is read.** An `over` standing as a
   statement takes one: its value unused, each call is for its effects, and no target reads its
   replies (`OverExpr.unused`). What ends a body whose value is unused stands so too, at any depth:
   an `over` ending the function of an unused `over`, or a branch of an `if` that is a statement
   (or ends such a body). Where the `over`'s value is used, a function that may reply `()` is
   refused, as a silent one is (6). A function replying `()` given where a value is wanted
   (`f(() -> {})`, `f`'s param `() -> (Integer)`) is refused: a lambda given as an arg is judged
   by its type against its slot's, as a named function is.

10. **An `if` used as a value can't have a silent branch.** `return if (c) { b.q... } else { 1 }`:
    that branch gives no value, nor a reply to stand for one; refused with its own message. As a
    statement, it stands.
