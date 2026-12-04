---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/6f87837ee51bd94bee61faace8579fb8e30421ec
---
# An actor should read and write its own entries as `self[key]`

## Decision (the user, 2026-12-01)

`notes/actor-entries-are-public-only-2026-12-01.md`: an actor's entries are public only
(`@[key]`, `set @[key]`), and inside, the actor reaches them as `self["k"]`. Internal data is a
cell or a named function. This replaces the question the ticket was filed with (from
`a-subscript-works-inline-wherever-a-value-does`): how `self` reads a protected or private entry.

## Today (main, probed 2026-12-01, js)

```brevity
@log *List[Text] = []
@[key Text] = { return "#{key}!" }
set @[key Text] = (v Text) { @log <- List.append(@log, "#{key}=#{v}") }
@r = { x Text = self["k"]; return x }
@w! = { self["k"] <- "v" }
```

- **The read compiles silently wrong:** `self["k"]` becomes `"#<:>".named["k"]` (a field of the
  address string), so `@r` replies `undefined`, not `k!`. No silent acceptance.
- **The write doesn't parse:** "Expected RBRACE, got LBRACKET".
- `[key Text] = …` (protected) and `#[key Text] = …` (private) are accepted in an actor; from
  outside they answer `unhandled` (`__tests__/operators/actor_entries.test.js`), and nothing inside
  reads them.

The blocked `a-subscript-works-inline-wherever-a-value-does` has `self[k]` reading `@at__` in its
WIP (not on this workstation). Whichever lands second takes the other's work.

## Want

- `self["k"]` reads the actor's own `@[key]`; `self["k"] <- v` writes through its `set @[key]`;
  each as a call within the actor, as `self.f()` is.
- `[key T] = …` and `#[key T] = …` in an actor (and their `set` forms) are compile errors that
  say to use the public form, e.g. "'#[key]': an actor's entry is public: declare it '@[key]'"
  ("'set @[key]'" for a `set`). The wire
  tests for `:~[k]` and `:#[k]` become those compile-error tests; the test header and
  `__tests__/operators/index.md` (lines 135–136) say entries are public.
- A type's `[key]` keeps its bare form (a type's block holds only entries).

Done when `@r` replies `k!` and `@w!` writes `k=v` on js, erlang and rust, and the protected and
private forms are compile errors.
