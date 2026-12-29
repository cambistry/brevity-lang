---
created: 2026-12-04
---
# Investigate: should a subscribed function publish only a changed value? - I think this is done??

From the reactive-reads design (`notes/reactive-reads-2026-12-04.md`, "When a dependency publishes").

Today, by that design: every evaluation publishes, whether or not its value differs from the last.
So an edit to a ticket's body publishes its unchanged title, and each subscriber above evaluates
again.

Expect: not decided. Publishing only a changed value needs the last one kept per subscription.

Decide:

- Whether that is the language's to do or a program's. Leaning the language's (the user,
  2026-12-04), if it stays light: the publisher already keeps its subscribers and their args,
  and the last value is one more thing kept beside them.
- What "changed" compares: the reply's values, by value.
- Whether a subject may opt out, for a value too large to keep twice.
