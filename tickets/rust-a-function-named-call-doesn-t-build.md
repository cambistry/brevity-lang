---
created: 2026-12-09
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
