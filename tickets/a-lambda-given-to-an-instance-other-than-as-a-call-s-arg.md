---
created: 2026-12-09
---
# A lambda given to an instance other than as a call's arg

Follow-up of `a-function-value-passed-to-a-class-s-function-errors` (2026-12-09), whose decision
is notes/lambda-address-from-an-instance-2026-12-09.md: an actor's lambda passed into an instance
it holds reads `#<..:r:@0>` there, and a call through it goes up.

That ticket translates a lambda given as an arg of a call on the instance (positional or named,
or in a List arg on erlang). Not yet:
- **A construction's arg:** `k = K(f: () -> 1)`, a class param holding a function.
- **A field of a value passed in:** `k.f(R(g: () -> 1))` (js translates only the args themselves).
- **Rust, a lambda called after the call that gave it:** rust finds the holder on its stack of
  states set aside (`bv_up_call`), right while the holder waits on the call into the instance;
  one the instance stores (in a cell) and calls on a later message from someone else would find
  the wrong actor, or none. Js (the binding) and erlang (the spawn context) hold the holder itself.

Each with a test on every target, and its notes' open line answered.

## Blocked (2026-12-09)

Waits on `a-function-value-passed-to-a-class-s-function-errors` (in Review): this ticket extends its
translation (`#_down`, `bv_fn_down_`, `bv_fn_down`) and its up-calls, which aren't on `main` yet.
Nothing done. Next, once it lands: branch from `main`, then the three cases above, each with a test
on every target.
