# A function passed out in a body is called back while the body runs (2026-12-18)

A file actor's body runs before any message to it is handled: messages that arrive meanwhile
wait (plover/README.md). A body that passes one of its functions to another actor (`S.f(&g)`) and
waits on the reply would then never see `S` call `g`: a deadlock.

## Decision

- **A call at a function value the body has passed out is admitted before the body ends,** as
  the reply to the body's own call is. The callback is causally inside that call. Every other
  request to the actor still waits for the body.
- **The callback calls the value that was passed, not the name.** `S.f(&g)` hands over the
  function as it stands at that line, with the names it reads as bound there. It's addressed as
  that value (one address per binding, as a lambda's `@N` is), never resolved by the label `~g`
  in a scope still running.
- **A function passed out in a body reads only names bound above the passing line,** as a
  function handed to `over` does (notes/forward-reads-in-constructor-blocks-2026-11-11.md):
  `fn = () -> r`, `S.f(&fn)`, `r = 5` is a compile error. A file's functions otherwise read
  names bound after them (a handler runs once the body has), so this is the one case the
  passing line bounds. It holds for a lambda passed inline too.
- A function is never bound again, and an overload isn't extended once it's referenced
  (notes/overload-extended-before-reference-2026-12-18.md): both keep "the value that was
  passed" one function.

## Not taken

- The host naming the deadlock.
- Leaving it to the program.

## How a runtime admits it

The host notes each of the sender's own function values (`#<:~g>`, tagged `%f`) that leave a
file actor still in its body, and delivers a call at one (`to: ":~g"`, its op the last token)
before the body ends. In the actor, a body waiting on a reply answers such a call instead of
holding it: the same set of passed-out functions that answers a call at their address from
outside once they've left (notes/functions-as-values-2026-11-27.md).
