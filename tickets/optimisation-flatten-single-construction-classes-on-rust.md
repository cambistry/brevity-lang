---
created: 2026-10-29
commit: https://github.com/cambistry/brevity-lang/commit/ce87011a5a6db1952290f3eafed6baa59fc12c62
---
# Optimisation: flatten single-construction classes

Today: every class instance now gets its own state on rust and erlang, via the spawned-instance path (rust: instance pool plus child_<c>_dispatch_at; erlang: a spawned process per instance). Before that change, an ordinary class compiled to one shared set of state on its parent. That was faster, with no instance lookup and no process hop, but wrong whenever a class was constructed more than once.

Want: this ticket brings flattening back as an optimisation, applied only where it's provably safe. Flatten a class (state inlined into the parent, direct dispatch) only when the compiler can prove it has exactly one live instance:

- It's constructed exactly once, in the parent's constructor block or file init: not in a handler, loop, lambda, list literal or argument.
- That instance's reference never escapes: it isn't returned, passed as an argument, stored in a collection or another actor's field, or published.
- Its instance's address isn't used at all: not replied (a self-return), not named as its class (`:*`), not reachable from the wire. Anything that needs a real instance address keeps one.

Everything else stays on the spawned-instance path.

**Open questions**

- Is "never escapes" too strict? A reference passed to a private function and used only locally might still be safe. Strict to start: loosening is a later change to the pass alone.
- Debuggability: flattened and spawned classes must behave identically (state keys, subscription and re-emission order, #capture/#hydrate snapshots). The suite run both ways is the differential test; a shape it doesn't cover gets a test of its own.

**Acceptance**

- Measured (below) and pursued. After it's built, the same benchmark on rust and erlang shows the flat figures.
- No behaviour change: the whole suite gives the same results with flattening on and off. The flag to turn it off is part of the deliverable.
- classes/instances.test.js keeps passing, so multi-construction is never flattened.

## Decision (2026-12-04)

Pursue, on rust and erlang together, as a distinct pass. Optimisation must never hinder the language's
development:

- **Its own pass,** AST to AST, after validation and before codegen. It rewrites a class that
  qualifies into its parent's cells and functions, under names it reserves; codegen sees only
  ordinary cells and functions and knows nothing of flattening. Unflattened is the default
  path, so a new feature never has to account for it.
- **It flattens only what it can prove.** A form the pass doesn't know disqualifies the class:
  a new feature leaves classes unflattened, never broken.
- **Nothing the wire can see is flattened.** An escape includes: an instance whose address is
  reachable from outside (`:c:get`), a protected function of the actor, and a constructor
  that may be subclassed.
- **A flag turns it off,** and the suite runs both ways; the unflattened run is the reference,
  and a difference is the pass's bug.
- **Both targets at once.** The pass is ahead of codegen, so it serves rust and erlang alike;
  there's no per-target work to order. Erlang gains the most: the hop is most of a call there
  (~0.85 µs to ~0.2 µs), about a fifth of one on rust.

## Measured

Measured 2026-12-04 on `main` (51e26a8c), as the
acceptance asks first. A class built once at file init, its writer called in a loop, against
the same code as the file's own function and cell; the time to answer one call that loops:

| target | times | class instance | flat |
|---|---|---|---|
| rust | 1,000 | 26.3 ms | 19.8 ms |
| rust | 20,000 | 264.3 ms | 216.0 ms |
| erlang | 1,000 | 1.3 ms | 0.5 ms |
| erlang | 20,000 | 17.0 ms | 4.2 ms |
| js | 20,000 | 129.9 ms | 145.1 ms (no spawned instances on js) |

So per call: rust ~2.4 µs more (~22%), erlang ~0.6 µs more (~4×). That's an upper bound: the
loop does nothing but call. A program waiting on I/O or other actors gains far less.

Leaning: close, or defer. Rust's gain is ~22% only where calling a single-instance class's
functions is all a handler does, and the work is large: the escape analysis, a flag, and a
differential test of every optimised shape. Erlang's ratio is big, its absolute cost small.

Done: the benchmark (two scripts, run through `createActor`; not committed). Found
`fix-rust-a-class-writer-s-reply-written-to-a-cell-doesn-t-build` (Exterminate) writing it.
Next, if pursued: the safety analysis (constructed once at init, never escapes, no `class`) on
rust first, with the flag and the differential runs.
