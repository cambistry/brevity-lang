---
created: 2026-12-01
---
# Overload with []: fn = [lambda1, lambda2]

The broad idea:

[] is an untyped (Anything) List literal.

A list of *any kind* is a function in Brevity.

When called, it is traversed for the first function whose call profile matches the passed arguments.

That first-match function is run, and its result returned as the result of the list call.

A function may include a guard clause by returning `unhandled`, in which case the call attempt
advances to the next ticket in the list. If no function matches, then the entire list returns `unhandled`.

Any non-function value is returned immediately.

At the moment, a list may not contain a complex tuple, so only single-value returns are supported.
That may be worth reconsidering, but might mean that Tuple becomes a full type itself.

Example:

fn = [
  (x Integer) -> "int"
  (x Text) -> "string"
  "other"
]

---

Alternative idea:

The collection is a tuple, not a list.

Then the << operator seems to working on a tuple explicitly.

fn = (x Integer) -> "int"
fn << (x Text) -> "string"
fn << "other"



