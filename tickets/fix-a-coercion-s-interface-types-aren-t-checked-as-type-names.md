---
created: 2027-01-02
after: fix-value-is-read-as-a-type
---
# Fix: a coercion's interface types aren't checked as type names
Found reviewing `fix-value-is-read-as-a-type` (2027-01-02).

Problem: a coercion's interface accepts any name as a type:
```brevity
pass = (x Anything) -> x
fl = pass(5) as { get () -> (zork) }
```
compiles, on js, erlang and rust.

Expect: "'zork' is not a type", as in any other type position. A front test, with an arg type and a reply type.

## Waits on

`fix-value-is-read-as-a-type` (Accepted, not landed, 2027-01-02): this is its follow-up, and its fix builds on that branch's. Started once it lands.
