---
created: 2027-01-02
---
# rust runs every direct call to a never-waits function lean

A follow-up of `rust-calls-a-direct-call-directly` (parent `optimize-and-or-inline-local-self-call-messages`; notes/local-calls-go-direct-2026-12-31.md, "Decision 3 on rust": sync code stays lean). The rust half of `a-direct-call-passes-values-as-the-program-holds-them`.

Today: on rust, a direct call goes lean (`<name>_lean`: the body, the args as they're held, no Values between) only where the callee is one of the actor's private functions, never waits, has scalar positional params with no default, is given args of exactly those types, and ends on a `Reply`. Every other direct call runs its op's arm (`bv_direct__<op>`), which keeps the arm's Value args, `bv_as` checks and reply unwiring. That saves 4% a call against a message (4.7 to 4.5 µs), where lean saves 93% (4.4 to 0.29 µs; the Done of `rust-calls-a-direct-call-directly`). A class's functions and a lambda's calls stay messages.

Expect: a direct call to a function the tree marks never-waits goes lean, whatever its params and whatever its body's last statement:
- an Anything or union param, held as the program holds it;
- a default;
- named args;
- a rest;
- an arg whose type differs from its param's, checked once with `as`;
- a body whose value is an `ImplicitReturn`;
- a class's own functions, and a lambda or closure the tree marks direct.

The arm path stays only for a call that may wait. rust is profiled before and after, with the loop benchmark and the bv board's profile, as the parent's `## Profiles` does.
