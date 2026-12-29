---
created: 2026-12-09
---
# Add global terms

Expect:

global term Point(Integer, Integer) {
  @product = Point(x, y) -> x * y
}

`Point` becomes a term constant available to all files in the application, in the same way that HTML is exposed, for instance.

The term singleton is still hosted in the declaring actor. The application/opre host proxies invocations to the singleton.

Multiple declarations of the same term fail at compilation. Terms are an exact shape, and do not, for instance, accept overloads.

Out of scope: local override of the term shape or its singleton, which will be a language feature, including a local-tree proxy
of the term (super?) that changes the lens.
