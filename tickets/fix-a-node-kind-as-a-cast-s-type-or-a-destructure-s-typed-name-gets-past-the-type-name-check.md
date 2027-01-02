---
created: 2027-01-02
after: fix-value-is-read-as-a-type
---
# Fix: a node kind as a cast's type or a destructure's typed name gets past the type-name check
Follow-up of `fix-value-is-read-as-a-type` (review, 2027-01-02).

Problem: `value` is refused as a type in a param and a document's param, but gets past the type-name check in two more places, where `zork` is refused:
```brevity
pass = (x Anything) -> x
@g = { return pass(1) as value }
```
```brevity
f = () -> 1, 2
@g = {
  a value, b Integer = f()
  return b
}
```
Both: "No type for this value". With `zork`: "'zork' is not a type".

Expect: every type position reads a name through the one type-name check; both say "'value' is not a type". Front tests of each.

## Waits on

`fix-value-is-read-as-a-type` (Accepted, not landed, 2027-01-02): this is its follow-up, and its fix builds on that branch's. Started once it lands.
