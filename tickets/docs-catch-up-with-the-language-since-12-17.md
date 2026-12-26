---
created: 2026-12-26
commit: https://github.com/cambistry/brevity-lang/compare/main...t/docs-catch-up-with-the-language-since-12-17
---
# Docs catch up with the language since 12-17

The docs were last synced with the tests at `be74a0b6e` (2026-12-17). Since then main has 209 commits: 105 compile errors added and 15 removed in the tests, about 250 new test files, and 23 design notes. Bring the docs (md files, and comments in test files) back to what the tests show.

## Want

- **Wire.md** (the user, 2026-12-26: revise as I see fit). Check it against the tests. Write addresses bare, `main:Box:1`: `#<…>` and `&…` are both to be deprecated (the user, 2026-12-26).
- **Rest params:** none compile (untyped refused; typed "gathering is not built"). `destructure/index.md`'s Positional Destructure, `_` and one-name sections are built on `...args`: rebuild them on a call's reply.
- **Tuples:** a name holds one only as `...t = …`; `p = (1, k: "a")` is refused. A tuple has no reads and isn't called, doesn't nest, and isn't a List element. A bind takes one value. Fix `types/index.md` Tuples, check `VALUES_AND_ACTORS.md`.
- **Fences** close only on their own length: `core_types/index.md`'s example.
- **New compile rules** the docs don't state: a rebind keeps its type; `&x` or a call on a non-function; a maybe-null call is guarded; a read before declaration through a function; an overload's declared type matches a clause; read-only (`->`) vs writing (`=>`) function types.
- **New forms:** destructuring an `if` of calls; a function passed out in a body is called back while it runs.
- **Constructors:** a singleton `S = *{ … }` isn't called; check `*Name(...)` construction and header types against the tests.
- **Coverage:** each test directory's page names its test files (57 new ones outside `front/`).

## Not in scope

- The `cam` test dirs and the `"cam"` message key (the user: skip).
- Decisions in notes not yet in tests: ternary, empty bodies `() -> ()` / `-> ...`, Map literals, `port`, actor as addressed tuple, bare-is-outside-self, Wire types.
- `__tests__/front/` gets no page of its own here.

## Done

- Wire.md: addresses written bare; a protocol of values, written as JSON. Claims checked against the tests.
- Addresses written bare throughout the docs (the user, 2026-12-26); test-file comments keep the runtimes' `#<…>`, matching their assertions.
- Destructuring rebuilt on replies: positional and named, `_` and `...`, one name, holding a tuple (`...t = …`), from an `if`.
- Tuples held only by their spread (types, Values and Actors). Held-tuple reads `t[0]`, `t.k` documented as tested, pending notes/a-tuple-is-destructured-only-2026-12-24.md.
- Fence example closes on its own length.
- New rules on their pages: rebinds keep their type, guarded calls on maybe-null values, only functions are called or taken by `&`, read-only (`->`) vs writing (`=>`) function slots, an overload's declared type, singletons aren't called, a function passed out in a body reads names above the passing line.
- Service-doc constructor profiles as `(params) -> *{ … }`.
- Each test page lists its unnamed test files by first `describe`; a page for `__tests__/self/`; the tests README maps it and `front/`.
- Every new example compiles (js); behavior examples run. No jest run (docs only).
