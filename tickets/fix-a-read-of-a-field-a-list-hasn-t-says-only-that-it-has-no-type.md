---
created: 2026-12-31
branch: t/fix-a-read-of-a-field-a-list-hasn-t-says-only-that-it-has-no-type
---
# Fix: a read of a field a List hasn't, in a reply or an untyped bind, says only that it has no type

Follow-up of `a-bare-method-on-a-text-local-and-prepend-in-an-expression-give-internal-errors` (its review,
2026-12-31), on `t/parse-errors-and-diagnostics-say-what-is-wrong` at 1a0c37156; `main` the same.

Problem: a scalar's missing field is refused naming it wherever it stands; a List's only in a typed bind.

```brevity
@go = (l List[Integer]) -> { return l.nope }
```

gives "A reply's value has no type: nothing gives one. Write it: 'v T = …', then reply v", and `return l.size`
the same, where `s Integer = l.size` gives "'l.size': a List[Integer] has no field 'size' (line 2)".

Expect: a read of a field a List, a Map or a tuple hasn't is refused naming it (`'l.nope': a List[Integer] has
no field 'nope'`) in a reply, an untyped bind, an arg and an interpolation, before any "needs a type"; a front
test of each.
