---
created: 2026-11-26
---
# Clauses added with `<<` / `>>` on an inherited name should work

A subclass adding clauses to a function it inherits, with `<<` or `>>`, doesn't work
(super-in-a-function-calls-the-base-s-same-function, gaps-in-super-implementation). In such a
clause, `super` dispatches over the parent's clauses only.

**Done (2026-11-27):** a class whose first clause for an inherited name is `<<` gets, ahead of its
own clauses, one stand-in per parent clause, of that clause's profile, that runs `super`
(src/super_calls.js `lowerInheritedAppends`); the added clauses override nothing (`addedClause`,
skipped by the override check). Two parents defining the name is a compile error. Also: a reply of
a call to an own function with one known return type is tagged with it (src/call_types.js), which
the stand-ins need. Tests in __tests__/classes/super.test.js.
