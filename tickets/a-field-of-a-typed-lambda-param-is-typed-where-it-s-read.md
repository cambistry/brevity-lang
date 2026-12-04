---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/1320bd178802c828bc61e915128ae73e32821632
---
# Fix: a field of a typed lambda param is typed where it's read

Found building `the-board-model-places-cards-in-columns`. In a lambda whose param is typed as a
type (`(c Column) { … }`), a field of it isn't known by its type:

1. **js, an arg to another actor.** `Lists.cards(c.slug)` in the lambda sends `ty: [[null]]`, so a
   handler `@cards = (status Text)` answers `unhandled`. Bound first (`slug Text = c.slug`) it
   sends `Text`.
2. **rust, a typed bind.** This errors at runtime on rust (`ex: { typed: 'error' }`), and replies
   `['a', 'b']` on js and erlang:

```brevity
type Column(slug: Text, name: Text)
@typed = {
  known List[Column] = List.map(["a", "b"]) (s) { Column(slug: s, name: "n") }
  slugs List[Text] = List.map(known) (c Column) {
    x Text = c.slug
    x
  }
  return slugs
}
```

Want: a field read of a typed lambda param has its declared type, as one of a typed local does:
tagged as an arg, and bound, on js, erlang and rust, with tests.
