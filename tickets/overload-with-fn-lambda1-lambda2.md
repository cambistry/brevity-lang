---
created: 2026-12-01
---
# Design: overload with []: fn = [lambda1, lambda2]

Expect (the broad idea, not decided):

[] is an untyped (Anything) List literal.

A list of *any kind* is a function in Brevity.

When called, it is traversed for the first function whose call profile matches the passed arguments.

That first-match function is run, and its result returned as the result of the list call.

A function may include a guard clause by returning `unhandled`, in which case the call attempt
advances to the next ticket in the list. If no function matches, then the entire list returns `unhandled`.

Any non-function value is returned immediately.

Today: a list may not contain a complex tuple, so only single-value returns are supported. That may
be worth reconsidering, but might mean that Tuple becomes a full type itself.

Expect, for example:

fn = [
  (x Integer) -> "int"
  (x Text) -> "string"
  "other"
]

---

Expect (an alternative idea, not decided):

The collection is a tuple, not a list.

Then the << operator seems to be working on a tuple explicitly.

fn = (x Integer) -> "int"
fn << (x Text) -> "string"
fn << "other"



