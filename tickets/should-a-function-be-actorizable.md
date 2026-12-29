---
created: 2026-12-07
---
# Q: should a function be actorizable?

Expect: not decided. Proposed:

fn = { @go = { do_stuff } }
live = actor &fn \ only arity-0 functions

Case for: a function should be (is?) able to hold state during its execution, since it may receive
async callbacks, or otherwise, during its `await` phases.

fn = {
  @x *Integer = 0
  Svc.call(self) \ Svc calls back to function (self as address) and updates its public cell .x
  return @x
}

Hardly any leap at all to then say - don't spin down.

Likewise (proposed), a function can be made into a constructor:

fn = (i Integer) -> { @store *Integer = i; @inc! = { @store <- @store + 1 } }
Holder = *fn
h = Holder(0)
h.inc!
h.store \ 1

(Is this resonating TOO much with JavaScript??)
