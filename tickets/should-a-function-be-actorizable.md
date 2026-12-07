---
created: 2026-12-07
---
# Should a function be actorizable?

fn = { @go = { do_stuff } }
live = actor &fn

Case for: a function should be able to hold state during its execution, since it may receive
async callbacks, or otherwise, during its `await` phases.

fn = {
  @x *Integer = 0
  Svc.call(self) \ Svc calls back to function (self as address) and updates its public cell .x
  return @x
}

Hardly any leap at all to then say - don't spin down.

Is this resonating TOO much with JavaScript??
