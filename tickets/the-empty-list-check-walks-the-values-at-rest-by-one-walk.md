---
created: 2026-12-26
---
# The empty-list check should share the one walk of the values at rest

Follow-up of `a-collection-literal-of-mixed-elements-at-rest-needs-a-declared-type` and
`braces-are-never-an-empty-body-and-an-untyped-empty-literal-is-refused`, both in Review on
2026-12-26.

Today: each walks the values at rest with no written type (a bind's value, a reply no header
declares): the first by `src/at_rest.js` `eachAtRest`, the second by its own walk in
`src/empty_lists.js`.

Expect: once both land, `refuseUntypedEmptyLists` uses `eachAtRest`.
