---
created: 2026-12-11
---
# Can a named-slot-only tuple be expressed with just {} in opre?

The issue is potential confusion with subops, which are JSON objects.

However, [op fields]:

["$new", {...}] \ that has to be a subop, since it is applying against a result
[{k: "val"}, "$new"] \ that has to be a value, since it is first and not a string
["$new", {k: "val"}, "change!"] \ must be a value since no op key
["$new", {op: "inc!", ty: ":child"}] \ could be a value? except there is no op following
["$new", {op: "swap!", ty: ":child"}, "reduce!"] \ could be a value with an op key applied with `reduce!` or a subop, reduce applied with no args

related question -- what about the distinction between an op and a string arg?

op: ["switch!", "apply!"] 

Is that two ops in succession, or an op with one arg? In this case, it would seem to depend on the shape of the target interface.

That is too fragile.

Yikes. My zest for simplification might have gone too far.

## Decision

In the op field, no, becuase {} is a control structure.

In the re field, yes? Unless consistency is the higher value.
