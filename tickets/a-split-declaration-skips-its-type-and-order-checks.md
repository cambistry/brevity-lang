---
created: 2026-12-17
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-split-declaration-skips-its-type-and-order-checks
---
# Fix: a split declaration skips its type and order checks

A local can be declared without a value and assigned later (`x Integer`, then `x = 42`;
`operators/assignment.test.js`, shown in `__tests__/values/index.md` and
`__tests__/operators/index.md`).

Problem: the compiler checks neither the type nor the order. On the js runner:

| Case | Today |
|---|---|
| declare, assign, use | works |
| use before assign | compiles; errors at run time |
| declared, never assigned, used | compiles; errors at run time |
| assigned twice | compiles; the second wins |
| `x Integer` then `x = "a"` | compiles; replies `"a"` typed `Integer` |
| assigned in an `if` (one branch or both) | refused: "Cannot re-bind 'x' inside an if block" |
| declare then assign at file level | refused: "Conflicting type declarations for 'x': 'Integer' vs 'Anything'" |

Problem, the sharpest case: `p Point = (x: 1, y: 2)` is rightly refused (a tuple isn't a `Point`),
but split, it compiles and `p.x` replies with no `re`:

```brevity
term Point(x: Integer, y: Integer)
@f = () -> {
  p Point
  p = x: 1, y: 2
  return p.x
}
```

Expect, so the docs can say it plainly:

- an assignment to a declared name is checked against its type, as the one-line form is
- a read before the name is assigned on every path is a compile error
- a declared name is assigned once (superseded 2026-12-18, below: a later assignment is a rebind,
  held to the declared type, so "the second wins" above is right)

Decide (decided below): assignment in both branches of an `if` (likely yes), and the file-level form.

Once it lands, `values/index.md` and `operators/index.md` state the rule.

## Decided (2026-12-17, defaults the ticket leaned to)

- **Assignment in both branches of an `if`:** yes, as each branch's last statement (an `else if`
  chain with a final `else` too); the `if` is then the bind's value.
- **The file-level form:** the same rule; `x Integer`, then `x = 42`, is `x Integer = 42`.

Design: `notes/split-declarations-2026-12-17.md`.

## Done

- `src/split_decls.js` (`settleSplitDecls`, run as the parse ends): a name declared without a
  value is the one-line typed bind at its assignment, so its value is checked as `x Integer = 42`
  is, and generated as it is on every target. Refused: a read before the assignment (a closure
  made before it too), a second assignment, an assignment on only some paths (one branch, before
  a branch's last statement, in a loop). Each message names the line.
- A declaration of a name already bound, declared again, or followed by a typed bind of it stays
  a type annotation (`types/type_declaration.test.js`'s `@hoisting`, `@tripleDecl` and the
  Conflicting errors pass unchanged).
- `functions/lineal_form.test.js` asserted a lineal body's `n Integer` read unassigned compiles,
  as if it were a param (`double(5)`); it isn't a form (params are in the header,
  `notes/lineal-definitions-2026-11-25.md`, and on `main` such a function answers `bad_op` to an
  arg). The test asserts it's refused.
- Rust: a Text literal bound in a branch of an `if` that is a typed bind's value built
  `let t: String = "a"` (`main` too, from the one-line form): `.to_string()` added.
- A destructure binding the name is its assignment: its slot takes the declared type
  (`n, t = pair()` is `n Integer, t = pair()`); a slot typed already leaves the declaration an
  annotation.
- `Assign` nodes keep their line (`loc`), for the messages.
- Docs: `values/index.md` and `operators/index.md` state the rule.
- Tests: `__tests__/operators/split_declaration.test.js`, runtime on every target (a body, a term,
  a lambda, a file's, both branches, an `else if` chain) and the compile errors.

Follow-up (top of To Do): `a-split-declaration-rebinds-as-the-one-line-form-does`: a one-line
typed bind can be rebound, a split one is assigned once (as this ticket asked); the user's call.

### Probed

`main` (a8904869) beside the branch; runtime on js, erlang and rust.

| Shape | `main` | branch |
|---|---|---|
| declare, assign, use (body, lambda, file) | works | works, typed as declared, all three |
| use before assign | compiles; errors at run time | refused: "'x' is read before it's assigned (line 4)" |
| declared, never assigned, used | compiles; errors at run time | refused, the same |
| assigned twice | compiles; the second wins | refused: "'x' is assigned twice (line 5)" |
| `x Integer` then `x = "a"` | replies `"a"` typed `Integer` | refused: "Cannot bind 'x Integer' to a value that is Text" |
| `p Point` then `p = (x: 1, y: 2)` | compiles, `p.x` replies no `re` | refused: "Cannot bind 'p Point'" |
| assigned in both branches (and an `else if` chain) | refused: "Cannot re-bind 'x' inside an if block" | `a!`/`b`, `one`/`none`, all three |
| assigned in one branch | refused (re-bind) | refused: "'x' isn't assigned on every path (line 5)" |
| read in the `if`'s condition, then assigned in its branches | refused (re-bind) | refused: read before assigned |
| assigned in a `repeat while` body | refused: "Cannot re-bind 'x' inside a while block" | refused: not on every path |
| a closure reading it, made before the assignment | compiles | refused: read before assigned |
| file level: declare, then assign | refused: "Conflicting type declarations" | works, all three |
| file level: assigned twice | refused (Conflicting) | refused: assigned twice |
| file level: read by another file bind before the assignment | refused (Conflicting) | refused: read before assigned |
| in a class's function | works | works, all three |
| guard between declaration and assignment (`if (c) { return 0 }`) | works | works, all three |
| a lineal (`-->`) handler's body | works | works, all three |
| a named reply (`return w: w`) | works | works, all three |
| a writer (`@bump!`), the value written to a cell | works | works, all three |
| `x = 1`, then `x Integer` (annotation after) | works | works |
| `x Integer`, then `x Integer = 5` | works | works |
| `n Integer`, then `n, t = pair()` | works | works, `n` typed `Integer`, all three |
| `t Integer`, then `n, t = pair()`, `t` a Text | compiles | refused: "Cannot bind 't Integer' to 'pair()'", as `n, t Integer = pair()` is |

Not probed: a split declaration in a `catch` body.

## Sent back from review (2026-12-17), answered

Reviewed at `d30c6048`, on `main` a8904869 (merges cleanly). The body's rule holds on js, erlang
and rust, and the probe's other shapes are right: a class body's `x Integer` then `x = 5` (and
`x = n` from a class param) answer 5 and 3 on all three (`main` refused them); a split declaration
nested in a branch that assigns the outer name answers 2; one in a lambda body compiles (`main`
refused it); a field `(x: 1)`, `p.x` and a lambda's own param `x` aren't taken for reads;
`"#{x}"` before the assignment is.

1. **At file level and in a class body, a name declared without a value, never assigned, and
   read still compiles.** The decision says file level follows the same rule, and in a body
   "read and never assigned" is refused. File params are in the header (`* @n Integer *`), so a
   bare `x Integer` there is this form, not a param.

   ```brevity
   x Integer
   @go = { return x }
   ```

   ```brevity
   K = *{
     x Integer
     @get = { return x }
   }
   @go = { k = K()
    return k.get() }
   ```

   Today, all wrong; expect a compile error:

   | | `main` | branch |
   |---|---|---|
   | js | replies `ty: 'Integer'`, no `re` | the same |
   | erlang | `re: null, ty: 'Integer'` | the same |
   | rust | internal error: "Cannot read properties of null (reading '_precomputed')" | the same |

2. **Nit:** a read in interpolation before the assignment is refused with no line:
   "'x' is read before it's assigned: a name declared without a value…" (the others name it).

Left as the note says: a branch that leaves with `return` isn't an assignment,
`if (c) { return 0 } else { x = 3 }` is refused ("isn't assigned on every path"); the guard form
`if (c) { return 0 }`, then `x = 3`, works.

### Before readying again

1. At file level and in a class body, a name declared without a value, never assigned and read,
   is refused as in a body: a compile-error test for each.
2. The read-before-assigned message names the line for a read in interpolation.

### Answered

Rebased onto `main` (be74a0b6): its docs commit described the split form as this ticket's open
gap; `values/index.md` keeps this branch's rule, with `main`'s Point example and its link from
`operators/index.md`.

1. **A file's or a class body's name declared without a value, never assigned and read** is
   refused: read by the file's lines after it or by any of the actor's functions not binding the
   name itself (src/split_decls.js `settleFile`). Tests: "at file level, read and never assigned",
   "in a class body, read and never assigned".
2. **A read in interpolation** names its statement's line (its parts carry none). Test: "read in
   interpolation before it's assigned".

### Probed after the send-back

`main` (be74a0b6) beside the branch, compiled on js:

| Shape | `main` | branch |
|---|---|---|
| file `x Integer`, `@go = { return x }` | compiles (js no `re`, erlang `null`, rust internal error) | refused: "'x' is read before it's assigned (line 2)" |
| class body `x Integer`, `@get = { return x }` | the same | refused (line 3) |
| `t = "#{x}"` before `x = 1` | compiles | refused (line 3) |
| file `x Integer`, a function with its own param `x` | compiles | compiles |
| file `x Integer`, never read | compiles | compiles |
| file `x Integer`, a function assigning `x = 3` | refused: "Cannot re-bind 'x' inside a function" | refused: read before it's assigned |

## Sent back from review (2026-12-18)

Reviewed at 61934293. The user: a file is an actor scope, so a split declaration, its first bind and a
rebind work the same at file level as in a body; and a later assignment is a rebind, not an
error. Problem: the branch refuses a second assignment ("assigned once"), in a body and at file level:

```brevity
x Integer
x = 1
x = 2          \ branch: 'x' is assigned twice (line 5); main: compiles, the second wins (expect this)
```

while the one-line form `x Integer = 1`, then `x = 2`, compiles on both. At file level a
same-type rebind is an internal error on `main`:

```brevity
xs = [1]
@f = { return xs }
xs = [2]       \ main: internal: 'xs' was bound with no type; expect it to compile, `f` replying [2]
```

Kept as built: both branches of an `if` assigning it as their last statement (the `if` is the
bind's value); the file-level split form.

Before readying again:
1. Drop the assigned-once rule, in a body and at file level. A later assignment is a rebind held
   to the declared type: `x = 2` compiles, `x = "a"` is refused (a rebind keeps its name's type).
2. Keep the other checks: a read before the first assignment; an assignment not made on every path.
3. File level follows the body's rule: the split form, its first bind and a rebind. The case above
   replies `[2]`. A handler reading a rebound file-level name sees the value it holds once the
   actor is made, wherever the handler is written (a default; the lines run in order as the
   actor is made, handlers after).
4. Tests, every target: `assigned twice` becomes a runtime case replying `2`, in a body and at
   file level, with a refused `x = "a"` beside each; a name assigned by an `if`'s branches,
   rebound after it.
5. `notes/split-declarations-2026-12-17.md`: file level and body share one rule; its open item
   closed. Close `a-split-declaration-rebinds-as-the-one-line-form-does` as settled here.

### Answered (2026-12-18)

1. **Assigned once, dropped,** in a body and at file level: once a declared name is assigned,
   what follows is as after the one-line form, a later assignment a rebind held to its type
   (src/split_decls.js).
2. **Kept:** a read before the first assignment; an assignment not made on every path.
3. **File level, a body's rule.** A file's rebinds didn't compile on `main`, split or not:
   `count Integer = 1`, `count = 2` was "Conflicting type declarations… 'Integer' vs 'Anything'",
   and `xs = [1]`, `xs = [2]` "internal: 'xs' was bound with no type". A file's untyped line is a
   TypedAssign of no type: the consistency check took it for `Anything`, and the rebind check
   recorded no type for it (src/validate.js); a rebind added a second declaration of the cell,
   which erlang's `hydrate` writes twice (src/parser.js: a cell is declared by its first bind).
   A handler reading a rebound name, written before the rebind, replies the last value.
4. **Tests** (`operators/split_declaration.test.js`, every target): a body's `x = x + 1` after the
   split assignment, `2`; a file's split `count` rebound, `2`; `xs = [1]` rebound to `[2, 3]`,
   read by a handler written between them; a name an `if`'s branches assign, rebound after
   (`b!`). Refused: `x = "a"` after the split assignment, in a body and at file level.
5. `notes/split-declarations-2026-12-17.md`: one rule for a file and a body, a later assignment a
   rebind; its open item closed. `a-split-declaration-rebinds-as-the-one-line-form-does` closed as
   settled here. `values/index.md` and `operators/index.md` say it.

### Probed after this send-back

| Shape | `main` | branch js / erlang / rust |
|---|---|---|
| `x Integer`, `x = 1`, `x = x + 1` in a body | refused: assigned twice (the previous branch) | `2` |
| the same, `x = "a"` | the same | refused: "a rebind keeps the name's type, Integer" |
| file `count Integer`, `count = 1`, `count = 2` | refused (Conflicting) | `2` |
| file `xs = [1]`, handler, `xs = [2, 3]` | internal: 'xs' was bound with no type | `[2, 3]` |
| file `n Integer = 1`, `n = 5`, read by a handler written before | refused (Conflicting) | `5` |
| file `n = 1`, `n = "a"` | internal error | refused: "a rebind keeps the name's type, Integer" |
| a class body's `x Integer`, `x = 1`, `x = 2` | refused (Conflicting) | `2` |
| a lambda's `y Integer`, `y = 1`, `y = y + 2` | compiles | `3` |
| `if` branches assign `z`, then `z = z + "!"` | refused (re-bind in an if) | `b!` |

## Sent back from review (2026-12-18)

Reviewed at c1bf4978, on `main` e3078268 (merges cleanly). Right on js, erlang and rust: both
branches of an `if` then a rebind (`20`), a handler written before a file's assignment (`5`), a
lambda's own param of the same name.

1. **js drops a file's first bind when the name is bound again.**

   ```brevity
   n = 1
   n = n + 1
   @f = { return n }
   ```

   Expect `2` on every target. Today:

   | | `main` | branch |
   |---|---|---|
   | js | refused (internal: bound with no type) | the actor's making throws "Cannot convert undefined to a BigInt" |
   | erlang | refused | `2` |
   | rust | refused | `2` |

   The cell's field has no initializer; `#init` holds only `this.#b_n = _bv_int_op(this.#b_n, '+', 1n)`.
   `n = 1`, `n = 2` replies `2` only because the last value wins (the branch's `xs` test passes
   the same way). The split form `n Integer`, `n = 1`, `n = n + 1` throws the same.

2. **Regression: a file-level destructure of a declared name is refused.**

   ```brevity
   pair = () -> (1, "a")
   n Integer
   n, t = pair()
   @f = { return n }
   ```

   Expect it to compile, the destructure being the assignment. Today:

   | | `main` | branch |
   |---|---|---|
   | js | `1` (`t` `"a"`) | refused: "'n' is read before it's assigned (line 4)" |
   | erlang | the `.erl` fails to compile | refused, the same |

   A body takes the destructure as the assignment (`settleDecl`); `settleFile` doesn't, so the
   never-assigned check fires, with a wrong message.

3. **Gap: at file level, both branches of an `if` assigning the name is refused** ("read before
   it's assigned"), though a body takes it and the note says a file has a body's rule. `main`
   refuses too ("Cannot re-bind 'z' inside an if block").

   ```brevity
   *(c: *Boolean) -->
   z Text
   if (c) {
     z = "a"
   } else {
     z = "b"
   }
   @f = { return z }
   ```

Nit: in a handler, `x Integer` where `x` is a file cell or a class param says "'x' is read before
it's assigned"; `main`'s "Cannot re-bind inside a function" names the real fault.

### Before readying again

1. js: a file's first bind survives a rebind; `n = 1`, `n = n + 1` replies `2`, and the split form
   too. Runtime test on every target, a rebind reading the name.
2. At file level, a destructure binding a declared name is its assignment (`n Integer`,
   `n, t = pair()`), as in a body. Runtime test on every target.
3. At file level, both branches of an `if` assigning the name, as in a body. Runtime test on
   every target.

### Answered (2026-12-18, the third send-back)

Rebased onto `main` e3078268.

1. **js kept only a file cell's last line:** `withInheritedState` (src/subclass.js) keeps one
   initial value per cell, the nearest class's, so a subclass's overrides its parent's; it dropped
   the actor's own earlier lines too, a rebind's first bind among them. A class's own lines all
   run in order; an inherited value gives way to one the class assigns, and of two inherited the
   nearer is kept, as before. `hits = 1`, `hits = hits + 1` is `2`; the split form too.
2. **A file-level destructure of a declared name is its assignment** (src/split_decls.js
   `settleFile`): its slot takes the declared type, and the declaration goes, the destructure
   declaring the cell (two declarations made erlang's `hydrate` bind `V_Pn` twice). `pn Integer`,
   `pn, pt = pairAt()` is `[1, 'a']`, `pn` an `Integer`.
3. **At file level, both branches of an `if` assigning the name** make the `if` its value, as in a
   body: `zz Text`, `if (flag) { zz = "a" } else { zz = "b" }` is `"a"`.

Tests (`operators/split_declaration.test.js`, "at file level: a rebind reading the name, plain and
split; a destructure; both branches of an if"), every target. The nit (a handler's `x Integer`
naming a file cell says "read before it's assigned") is left as it is.

| Shape | `main` js / erlang / rust | branch, all three |
|---|---|---|
| file `hits = 1`, `hits = hits + 1` | refused, all | `2` |
| file `tally Integer`, `tally = 1`, `tally = tally + 1` | refused, all | `2` |
| file `pn Integer`, `pn, pt = pairAt()` | `1` / no build / not run | `[1, 'a']` |
| file `zz Text`, an `if` assigning it in both branches | refused, all | `"a"` |

## Sent back from review (2026-12-19)

The last send-back's points are met: a file's `n = 1`, `n = n + 1` replies `2` on js, erlang and
rust (the split and typed forms too), a file-level destructure binds a declared name, and a
file-level `if`'s branches assign it.

**A subclass inheriting a parent's class-body rebind builds a broken actor.** A class body's
rebind compiles now (`main` refused it); `withInheritedState` keeps the class's own lines but
only one inherited line per cell.

```brevity
K = *{
  a = 1
  a = a + 1
  @get = { return a }
}
Kc = K ^ *{
  @more = { return a + 100 }
}
kc = Kc()
@kc = { return kc.get(), kc.more() }
```

| | `main` | branch |
|---|---|---|
| js | refused (internal: 'a' was bound with no type) | making the actor throws "Cannot convert undefined to a BigInt" |
| erlang | refused | the actor never comes up |
| rust | refused | `[1, 101]`; expect `[2, 102]` |

Nit: at file level, an assignment in one branch of an `if` is refused as "'z' is read before it's
assigned"; a body says "isn't assigned on every path".

### Before readying again

1. A subclass inherits every one of its parent's lines for a cell it doesn't assign, in order:
   `Kc` above replies `[2, 102]`, a runtime test every target.
2. Optional: the file-level one-branch case gets the body's message.

## Rechecked (2026-12-29, `main` 22b94877c)

`main` still has none of it: a file's `x Integer` never assigned and read compiles, and so does
`x Integer`, `x = "a"`. The decisions, the answered send-backs and the tests stand. The last send-back's
step 1 is what the branch had left: a subclass inherits every one of its parent's lines for a cell it
doesn't assign, in order (`Kc` replies `[2, 102]`).

The branch is from 2026-12-18, before the tree restructure (181 commits behind). Kept to draw on: take what holds, its
tests and rules first, onto the front end as it stands. Kept out of group 1's merged tickets: it is a
ticket's work by itself.

## Done (2026-12-29, on `t/the-compiler-refuses-what-doesn-t-fit`)

The old branch's rules and tests are carried onto the front end as it stands. A typed bind is an
`Assign` marked `declared`, so `src/split_decls.js` (`settleSplitDecls`, run as the parse ends)
reads and writes that shape.

- **The split form is the one-line typed bind at its assignment,** in a body, a class body and at
  file level: its value is checked as `x Integer = 42` is. A read before the first assignment, or
  an assignment on only some paths, is refused. Both branches of an `if` assigning it, each as its
  last statement, make the `if` its value. A destructure binding it is its assignment. A later
  assignment is a rebind, held to its type.
- **A handler reads a file's rebound name as its last bind,** wherever the handler is written
  (src/validate.js, the file rebind lowering). A plain function made between the binds still reads
  the bind in force there. On `main`, `xs = [1]`, then `@go = { return xs }`, then `xs = [2, 3]`
  replied `re: 1`: the first bind, mis-tagged.
- **A subclass inherits every one of a parent's lines for a cell it doesn't assign, in order**
  (src/super_calls.js `underOwn`, src/subclass.js). The last send-back's `Kc` replies `[2, 102]`.
- `functions/lineal_form.test.js`: a lineal body's `n Integer` read unassigned is refused, as the
  old branch had it.
- The old branch's rust `.to_string()` patch wasn't needed: the branch cases pass on rust without
  it.
- Docs: `values/index.md` and `operators/index.md` state the rule. Note:
  `notes/split-declarations-2026-12-17.md`, with the inheritance rule added.
- Tests: `operators/split_declaration.test.js`, runtime on every target (with the subclass step).
  `front/operators/split_declaration.front.test.js` holds the compile errors. Two matches there
  were tightened to their messages, and the class-body case uses a class (`K = () -> *{ … }`): the
  old `K = *{ … }` is a singleton, and `K()` is refused.

Filed: `a-subclass-s-read-of-its-parent-s-cell-has-no-type` (Inbox). A subclass's `a + 100` of a
parent's `a Integer` is refused as untyped on `main` too. The runtime step binds it typed first.

### Probed

`main` fa0ef06b6 beside the branch, compiled on js, erlang and rust. Values come from the
runtime tests.

| Shape | `main` | branch |
|---|---|---|
| body: declare, assign, use | compiles | compiles, `42` |
| body: use before assign | compiles | refused: "'x' is read before it's assigned (line 4)" |
| body: never assigned, read | compiles | refused, the same |
| body: `x = 1`, `x = x + 1` | compiles | `2` |
| body: `x Integer`, `x = "a"` | compiles | refused: "Cannot bind 'x Integer' to a value that is Text" |
| body: `p Point`, `p = x: 1, y: 2` | refused (abandoned named value) | refused: "Cannot bind 'p Point' to a value that is (x: Integer, y: Integer)" |
| both branches of an `if` | refused (re-bind in an if) | `a`/`b` |
| one branch | refused (re-bind in an if) | refused: "'z' isn't assigned on every path (line 5)" |
| file: declare, assign | compiles | compiles |
| file: never assigned, read | compiles | refused (line 3) |
| file: `x Integer`, `x = "a"` | refused (as a rebind) | refused: "Cannot bind 'x Integer'" |
| file: a destructure of the name | compiles | `[1, 'a']` |
| file: `xs` rebound, read by a handler between | `re: 1` | `[2, 3]` |
| class body: never assigned, read | compiles | refused (line 4) |
| subclass of a parent's `a = 1`, `a = a + 1` | rust `[1, 101]`; js, erlang fail | `[2, 102]`, all three |
