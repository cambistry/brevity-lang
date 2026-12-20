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

### Before readying again

1. Every read of a name goes through `rustIdent`, an inlined lambda's param included; the shape
   above in the test, every target.
2. The escape one-to-one: `bv_call` and `u_bv_call` side by side build and reply, every target.
