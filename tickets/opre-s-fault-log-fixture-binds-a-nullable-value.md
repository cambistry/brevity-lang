---
created: 2026-12-05
---
# Fix: opre's fault-log tests fail to build their fixture

`__tests__/opre/faults/faults.test.js` fails all 5 of its tests, on `main` too: its fixture app
(`__tests__/opre/faults/fixtures/app/__main__.bv`) no longer compiles.

```
Cannot bind 'v Integer' to a value that may be null (Integer | null): assert it with 'as Integer', or give a default with '??'
```

The bind is `v Integer = List.at(xs, k)`: `List.at` replies `T | null`, and the null-bind check
(src/validate.js, `checkNullableUses`) refuses it. The fixture means to fault on a bad index, so
`as Integer` keeps its point. `npm run test` doesn't run the opre project, so this went unseen;
`--selectProjects=opre` shows it. Check the fixture's other binds (`10 / k`, `b.first()`) as well.
