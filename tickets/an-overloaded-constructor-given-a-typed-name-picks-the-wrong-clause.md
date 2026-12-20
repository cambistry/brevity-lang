---
created: 2026-12-20
---
# Fix: an overloaded constructor given a typed name picks the wrong clause

Found working `a-sum-of-a-public-class-s-call-and-an-overload-clause-s-call-has-no-type`
(2026-12-20), on `main` (165220cf9), js and erlang alike (rust not run).

```brevity
C = (n Integer) -> *{ @get = { n } }
C << (t Text) -> *{ @get = { 4 } }
@go = (t Text) -> { C(t).get() }
```

Problem: `{ go: 'ab' }` replies `re: "ab", ty: 'Integer'`: the call took the `Integer` clause,
given a Text. The same through a file function (`size = (t Text) -> { return C(t).get() }`). A
literal (`C("ab")`) takes the Text clause and replies 4.

Expected: `4`, on every target, with a runtime test; and a typed bind (`s Text = …; C(s)`) the
same.
