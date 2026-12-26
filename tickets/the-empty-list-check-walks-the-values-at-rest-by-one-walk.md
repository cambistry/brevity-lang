---
created: 2026-12-26
---
# The empty-list check walks the values at rest by one walk

Follow-up of `a-collection-literal-of-mixed-elements-at-rest-needs-a-declared-type` and
`braces-are-never-an-empty-body-and-an-untyped-empty-literal-is-refused`, both in Review on
2026-12-26. Each walks the values at rest with no written type (a bind's value, a reply no
header declares): the first by `src/at_rest.js` `eachAtRest`, the second by its own walk in
`src/empty_lists.js`. Once both land, `refuseUntypedEmptyLists` uses `eachAtRest`.
