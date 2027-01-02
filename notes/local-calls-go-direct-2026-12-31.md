# Local calls go direct: what a direct call keeps, and which calls may

**Date:** 2026-12-31. Decisions 1–8 are the user's (2026-12-31).
**Builds on:** notes/every-call-is-a-message-2026-12-24.md (decision 6: a direct call to an inside address "may change how a call is delivered, never its reply"), notes/self-send-vs-direct-call-2026-05-09.md (the survey and the principle: a call whose receiver is proved in the caller's runtime may be direct, whatever its visibility), notes/open-turns-in-practice-2026-12-05.md ("Where a turn opens"). Where those differ from this note, this note wins.
**Shape:** a front-end pass marks each call that may go direct; every target reads the mark (notes/codegen-decides-nothing-2026-12-22.md).

## The rule

A call to self already never goes on the wire: its id is local. A direct call keeps everything a self-message gives its callee and its caller, and changes only how it is delivered. Every function keeps its dispatch arm, so a message from outside, through a function value or from an inherited caller still reaches it; documents and wire tables don't change.

## Decisions

1. **A turn opens only at a wait the program makes,** in the function itself or in one it calls: a call to another actor, a host service, or anything still delivered as a message. The message hop is not a wait, and a direct call opens no turn of its own. Direct is not synchronous: a callee that waits yields at its real wait, however deep. The pass marks each function *may wait* or *never waits* over the call graph (a function may wait if it makes such a call, or calls one that may; a cycle settles by iterating from *never waits*). On js a function that never waits is a plain function called with no `await`, since awaiting even a settled promise gives up the thread for a microtask; one that may wait is `async` and awaited. This is how erlang and rust already behave, so it brings js in line with them.

2. **What of the message a callee reads is passed to it, and only that.** The calling scope (`(:fr)`, `_scope` on js) is a hidden argument of a callee that reads it; a callee that doesn't read it gets nothing. The same holds for every other field of the message a callee can read, up to the whole message once a callee can read it whole. The pass records what each callee reads.

3. **A silent call** (`f...`) keeps its timing: it runs up to its first wait and the caller goes on; its reply is dropped, and neither its effects after that wait nor its errors reach the caller.

4. **A fault** in a directly called function reaches the caller as the same error, with the same op and message, as the error reply does today: a `catch` can't tell the two apart, and an uncaught fault ends the handler as the error reply does.

5. **Which calls may go direct:** an own function whose source is in the program, a lambda written in place, and a closure's arm. These stay messages:
   - an overload chosen at dispatch by its args' types;
   - a call whose address is a value read at run time;
   - a function inherited from an EXTERNAL class, known only by its document;
   - a function a subclass in the program overrides (a function no subclass overrides goes direct). A virtual direct call is left for later.

   The pass runs after every call's requirements are settled (public, protected, EXTERNAL-inherited, overrides) and the arms are named (src/fn_arms.js).

6. **A direct call isn't seen as a message:** no trace of it at `#dispatch` (Tensile, a debugging log). To see every call as a message, turn the switch off.

7. **The switch:** `BREVITY_DIRECT=off|on`, and an option `direct: false|true`, as `BREVITY_FLATTEN` and `flatten` are (index.js `flattens`). Off by default until every target reads the mark and the suite is green both ways; then on, with a run of the suite with it off kept in `npm run test` as the reference.

8. **Recursion goes direct,** and a direct call's stack is the target's: a deep recursion that ran as messages on js may overflow once direct, as it already may on rust. A loop of unbounded length is written with `repeat`, which has no depth.

## Silent calls today, by target

Probed on `main` (e054f7080): a handler calls a silent function of its own, then appends `c` (`d` after the faulting one), and replies the log.

| The silent callee | js | erlang | rust |
|---|---|---|---|
| appends `a`, no wait | `ac` | `ac` | `ac` |
| appends `a`, waits on another actor, appends `b` | `ac`, then `b` | `abc` | `abc` |
| appends `x`, then faults | `xd`, replied | the handler fails | the handler fails |

js keeps decision 3; erlang and rust don't. They run a silent self-call to its end, through its
waits, before the caller goes on, and a fault in it fails the caller. Their steps
(`rust-calls-a-direct-call-directly`, `erlang-calls-a-direct-call-directly`) bring them to decision
3's order and isolation, whether the call is direct or a message, and test both rows.

## Decision 3 on rust (the user, 2027-01-02)

- A fault in a silent self-call ends the callee, and the caller goes on, with the switch on and off.
- Running the callee only up to its first wait needs rust's code to be resumable there: rust waits in a blocking loop. The user chose to make the code that may wait resumable, after this epic (`rust-runs-a-silent-self-call-up-to-its-first-wait`), over a thread per silent call or a different rule on rust.
- **Sync code stays lean.** A function the pass marks never-waits, calling only others that never wait, is a plain synchronous call with none of that machinery. On rust, a direct call to one whose params are scalars, given args of their types, runs its body with the args as they're held: no message, no Values between.
