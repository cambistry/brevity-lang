---
created: 2026-12-14
---
# Design: revise op structure

Today: our solution for distinguishing values from functions in ops is to always wrap values in an
array/tuple.

The problem is that this does not serialize to Brevity, in which a tuple of one is not a valid form.

Expect (a proposal; what was settled is under "Worked through with the user"): a better approach is
perhaps to explicitly mark the function, rather than the value.

We have already proposed the convention of using the JSON object as the marker of a subop.
A value in Brevity is *either* a scalar, *or* it is a tuple, i.e. wrapped in an array.

So perhaps we can use {} as the "op" escape.

One option: the function name as the key. Function names are always strings, so this seems safe.

Might look like:

op: {$set: <value>}
op: {fn: [<arg1>, <arg2>]}

A simple op with no args reduces as it does today:

op: "fn"

This doesn't strike me as much weightier than the current syntax. Looks like the same number of character, in fact.
The weakness is that it uses a dictionary structure that *must* be constrained to a single pair, which feels
a little unnatural to me.

This ditches the RPN concept. Doesn't matter to me, as long as it is readable.

CHAINS

op: ["$new", {"update!": <val>}]

The chain principle still holds: the result of each op feeds into the next, so chaining is often done with 
self-return.

SUBOPS

op: ["$new", {$set: <value>, to: "&:child"}] 

Now the proposal is in trouble for two reasons:

1) The return value of the second op is :child. But then we are not actually returning the new actor address.
So the chaining concept fails.
2) The namespace for child functions has been polluted. Can't have a "to" function, for instance.

But perhaps this works:

op: ["$new", {op: {"$set": <value>}, to: "&:child"}]

Solves 2 in any case. 

1 still reads to me like it should return :child and not the outer `self`.

So either this needs a special notation (like an alternative to `to`) that says to dicard the result,
or an alternative that says to specifically change coordinates. I lean toward the first, e.g.

op: ["$new", {tap: {"$set": <value>}, to: "&:child"}]

That notation also works to chain a function on self but retain the self result.

op: [{$new: [<args>]}, {tap: "pop!"}]



## Worked through with the user (2026-12-15)

Written up in `notes/opre-call-objects-and-tap-2026-12-15.md` (main checkout, uncommitted). In
short, what is expected:

- **A call is a one-key object,** its value the args collapsed as values are: `f(5)` is `{ f: 5 }`,
  `Box().add!(1).total` is `["$new", { "add!": 1 }, "total"]`. No object in `op` has two keys.
- **`$tap` is a method whose one arg is a message** (`op`, `to` relative to the subject and
  defaulting to it, an `id`, its own `ty`): the subop, renamed for what every subop already does
  (`opre-subops-2026-11-15.md`: its result discarded, the subject kept). `$` because a Brevity
  function name can't start with one; an actor needn't support it. Only `$tap` takes a message;
  a same-target step never does.
- **A flat `$target` shift was set aside:** it has no end, so the target becomes state a reader
  tracks; nesting marks the scope.
- **Source form, `Box()(.rotate(45))`** (tentatively decided by the user): a tap is `(.step)` after
  a call's parens, the step's result discarded; taking the parens away leaves the untapped chain.
  Chains come from the source (`class-of-and-self-return-2026-11-23.md`), so no closure is merged
  into a message. `Box().(.x)` and `Box() { .x }` weighed in the note. A case of a slot's type is
  `::Case` (`notes/enums-2026-12-15.md`), so the leading dot is the tap's alone.
- **Open:** a chain's error reply; the migration (every target's wire crossing, the
  opre fixtures, the reply-shape matrix), to settle in full before building.
