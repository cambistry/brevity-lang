---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-function-named-call-doesn-t-build
---
# Rust: a function named `call` doesn't build

From the review of `a-function-field-built-here-holds-the-function-not-its-address`.

```brevity
call = (k Integer) -> { k + 1 }
@go = { call(1) }
```

Js and erlang reply 2. Rust fails cargo: ``duplicate definitions with name `call_fn` ``, the
function's method beside the runtime's own `call_fn`. Seen on that ticket's branch merged onto
`main` 94caf540; `main` alone wasn't run.

Want: a function's generated name can't meet one of the runtime's. Ask what else the naming lets
through (other `<name>_fn` methods of the runtime, a handler's name), and test those beside this.

## Reply-shape rows

Its cases are rows of the reply-shape matrix (`__tests__/types/reply_shapes.js`, `npm run report:shapes`), by name:
- `a call of a function named call`

## Rechecked 2026-12-15

Fixed on `main` (7be6f761): its repro gives the wanted result on js, erlang and rust. No test in the suite covers it. No test defines a function named `call` (only the report-only `HARVESTED` row). Wants: one, run on every target, and the runtime's other `<name>_fn` names.

What remains is test-only. `run-the-reply-shape-report-s-programs-in-the-suite` would cover most of it.

## Done

On `t/rust-a-function-named-call-doesn-t-build`.

- `call` builds on `main`: the runtime's own method is `bv_call_fn`. What else the naming lets
  through, as the ticket asks: a name of the program's in the runtime's own namespace. A function
  `bv_call` (its method `bv_call_fn`, the runtime's) didn't build, and a local named as one of the
  runtime's functions (`bv_as`) would shadow it. A name the program writes starting `bv_` is
  `u_bv_…` in rust (`rustIdent`, src/codegen/rust/types.js). A handler's name is no method (its arm
  is `arm_N`); a function's method is `<name>_fn`, which only `bv_call_fn` of the runtime's ends in.
- Test, `functions/names_the_runtime_uses.test.js`: functions named `call`, `bv_call`, `dispatch`,
  `receive`, `send`, `capture`, and a local `bv_as`; js, erlang, rust, browser.

### Probed

| Shape | `main` (e3078268) js / erlang / rust | branch, all three |
|---|---|---|
| `call = (k Integer) -> { k + 1 }`, `call(1)` (ticket) | `2`, all | `2` |
| `bv_call`, `bv_call(1)` | `3` / `3` / doesn't build (`bv_call_fn` twice) | `3` |
| `dispatch`, `receive`, `send`, `capture` | right, all | right |
| a local `bv_as Integer = 7` | right, all (the same script didn't build on rust) | `8` |

## Sent back from review (2026-12-19)

The escape (`rustIdent`, `bv_…` to `u_bv_…`) is right where every read goes through it. Two
shapes don't:

1. **Regression (rust): an inlined lambda's `bv_` param.** The binding is renamed, the body reads
   the raw name: `let u_bv_y: BigInt = …; (&bv_y + …)`, E0425.

   ```brevity
   @lam = {
     g = (bv_y Integer) -> { bv_y + 1 }
     return g(1)
   }
   ```

   | | `main` | branch |
   |---|---|---|
   | js / erlang | `2` | `2` |
   | rust | `2` | doesn't build |

2. **The escape isn't one-to-one.** A program's own `u_bv_call` meets the escaped `bv_call`: both
   give `fn u_bv_call_fn`, a duplicate definition.

### Answered (2026-12-20)

1. An inlined local function's params are read by their escaped names: the inline's scope
   (src/codegen/rust/statements.js, `childScope`) mapped each param to its raw name, so the body
   read `bv_y` beside `let u_bv_y`. It maps them through `rustIdent`, as it does the body's binds.
2. The escape is one-to-one: a name starting `u_` is escaped as one starting `bv_` is (`u_` +
   the name), so every escaped name starts `u_` and no name left as it is does.
3. Test (`functions/names_the_runtime_uses.test.js`): `u_bv_call` beside `bv_call` (11 and 3) and
   `@lam`'s `(bv_y Integer) -> { bv_y + 1 }` (2). Green on js, erlang, rust and browser; the js
   project green (390 suites).

#### Probed (2026-12-20)

Rust codegen, `main` 165220cf9 beside the branch; the branch's runtime rows run on js, erlang and
rust (a scratch test).

| shape | `main` | branch |
|---|---|---|
| `g = (bv_y Integer) -> { bv_y + 1 }`, `g(1)` | builds (no escape), 2 | 2 (the review's regression fixed) |
| `bv_call` and `u_bv_call` side by side | `bv_call` doesn't build | 3 and 11 |
| a local `u_x Integer = 3`, `u_x + 1` | 4 | 4 |
| a param `(u_k Integer)`, `u_k + 1` | 5 | 5 |
| a cell `u_c *Integer`, written and read | 2 | 2 |

## Sent back from review (2026-12-20)

Both points of the 2026-12-19 send-back are met. One regression, rust:

```brevity
K = (u_seed Integer) -> *{ @get = { u_seed } }
B = (bv_seed Integer) -> *{ @get = { bv_seed } }
@k = { K(3).get() + B(4).get() }
```

main replies 7; the branch doesn't build (E0425 "cannot find value `u_seed`", `bv_seed`) at
`self.state.insert("b_u_seed".to_string(), bv_bigint_to_value(&u_seed))`: the binding is escaped
(`u_u_seed`), the state store reads the raw name.

1. Route the constructor param's state store through `rustIdent`; check every other raw-name
   writer in `src/codegen/rust/program.js` (`initParams` / `constructorParams` inserts, `stateKey`).
2. `K` and `B` above in `names_the_runtime_uses.test.js`, replying 7, every target.

### Answered (2026-12-21)

1. **A constructor param's state store** (src/codegen/rust/handlers.js `genRustChildInit`) reads
   the escaped name, as its `let` binds it. The other raw-name writers checked: program.js's
   `initParams` and `constructorParams` inserts take the value from the args (`v.clone()`) under
   `stateKey`, a string key, never a Rust name; no other emitter reads a param by its raw name.
2. **Test:** `K = (u_seed Integer)` and `B = (bv_seed Integer)`, `@ctor` replying 7, in
   `functions/names_the_runtime_uses.test.js`; green on js, erlang, rust and browser. The js
   project green (10005).

Rebased onto `main` (af01473c2), clean; squashed to one commit.

#### Probed (2026-12-21)

Run on js, erlang and rust (a scratch test; `main` af01473c2 in a scratch worktree): the same on
all three, each side.

| shape | `main` | branch |
|---|---|---|
| `K(3).get() + B(4).get()`, `u_seed` and `bv_seed` constructor params | 7 | 7 |
| `T = (bv_t Text)`, `T("x").get()` | "x" | "x" |
| a default reading an earlier param, `D = (bv_a Integer, bv_b Integer = bv_a + 1)`, `D(1)` | 2 | 2 |
| a reference param, `R = (bv_r &Text)`, `R(&t)` | "r" | "r" |
| a cell from a param, `bv_c *Integer = bv_s`, `S(5)` | 5 | 5 |
