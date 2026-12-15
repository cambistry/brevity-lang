---
created: 2026-12-14
---
# revise op structure

Our current solution for distinguishing values from functions in ops is to always wrap values in an array/tuple.

The problem is that this does not serialize to Brevity, in which a tuple of one is not a valid form.

A better approach is perhaps to explicitly mark the function, rather than the value. 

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

Now we are in trouble for two reasons:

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


