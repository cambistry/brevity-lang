---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/a7bd0fe479563d36d7f57998a6ba835511bf78ab
---
# Fix: a zero-arity call without parens isn't a call in some places

`notes/zero-arity-calls-2026-11-06.md`: a call with no arguments may drop its parens wherever a
call can appear, and `f` means `f()`. Dropping them across `kanban/bv` (2026-12-02) found five
places where it doesn't, three of them silent.

Silent (compiles, does the wrong thing):
1. **A `sub` handler's body.** `sub Lists.changes, (n Integer) -> { arrange! }` compiles to the
   statement `arrange$w;`: the handler does nothing (`kanban/bv/model/board.bv`).
2. **A branch at a file's top level.** `if printing { print!(statuses) } else { start! }` compiles
   to `_ifv = start$w`: a ReferenceError at run time (`kanban/bv/__main__.bv`, its last line).
3. **A dependency's function in a top-level binding.** `args List[Text] = Process.args` compiles
   to `"#</system/process>".args`, a property of the reference's text: `undefined`.

Refused (an error where `f()` compiles):
4. **A bang call ending a bang function's body,** alone or ending a branch of its last `if`:
   `paint! = { if peeking == "" { paintBoard! } else { paintPeek! } }` fails with "'paint!'
   returns self, so a final value is discarded"; `paintBoard!()` compiles. A minimal case:

       n *Integer = 0
       paint! = { n <- n + 1 }
       key! = (k Text) -> {
         n <- 0
         paint!
       }

5. **A `Dir` entry's `read`.** `text, version = claims[slug].read` fails: "a Dir's entry is read
   as its type …, or sent 'read', 'write!' or 'delete!'"; `.read()` compiles.

Expected: each means its call, with parens or without, on every target. `kanban/bv` keeps the
parens at these sites until this lands; drop them then.

Find: `src/bare_calls.js` (`lowerBareCalls`, `lowerBareMemberCalls`): which bodies and positions
it visits. A sub handler, a top-level statement or binding, and a tail value look unvisited;
then what in the bang-return check (`returns self, so a final value is discarded`) reads a bare
bang as a value. Per `memory/compiler.md`, a bare name that is neither a call nor a value it can
read should fail where it's met, never compile to a no-op.
