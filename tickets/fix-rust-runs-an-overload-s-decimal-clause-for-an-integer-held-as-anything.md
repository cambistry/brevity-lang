---
created: 2027-01-02
branch: t/fix-rust-runs-an-overload-s-decimal-clause-for-an-integer-held-as-anything
---
# Fix: rust runs an overload's Decimal clause for an Integer held as Anything
Follow-up of `a-literal-arg-to-an-overloaded-function-picks-its-clause-differently-per-target` (review, 2027-01-02).

Problem: the front end picks the clause of every call it can settle. A call it can't settle is matched at run time, and rust's matcher lets an Integer into the Decimal clause:
```brevity
first = (x Decimal) -> "decimal"
first << (x Integer) -> "integer"
@any = (v Anything) -> first(v)
```
```
→ { id: '4', op: { any: 2 }, ty: 'Integer', fr: 'c' }
← js, erlang: { id: '4', re: 'integer', ty: 'Text', to: 'c' }
← rust:       { id: '4', re: 'decimal', ty: 'Text', to: 'c' }
```
A public `@first` sent `{ first: 2 }` from outside replies "integer" on rust; only the in-process match is wrong.

Expect: rust replies "integer", as js and erlang do, with a runtime test on every target.
