---
created: 2026-12-05
commit: https://github.com/cambistry/brevity-lang/commit/a9f9f27dd11fd6ea8b88a4e66929afaec19853f4
---
# Test what `use!` claims

Follow-up to `use-bang-should-bring-an-actor-into-existence` (`b54390a3`), from review. Its
tests show `use!` makes an actor and a root-level `use` doesn't; several of the ticket's rules
are untested, and some checks can be outrun.

## Gaps

- **`use` makes nothing, beyond the root.** Only `use Quiet` in the root's body is shown to make
  nothing. Neither a `use` in a function nor `use("…")` as an expression is.
- **The per-target test doesn't show `use` sends nothing.** `__tests__/syntax/use_bang.test.js`
  matches posts in order and ignores trailing ones. The body test expects only the `$use` to
  `./audit`; `use Reg` comes after it, so a wrong `$use ./reg` would go unchecked.
- **"It does not wait for the target's body" is untested.** `inner!` and `expr!` replies are
  awaited but not checked, and no target's body is slow.
- **The negatives can be outrun.** "A second `use!` does nothing" (the again and inner cases) is
  checked after a fixed 50 ms sleep, while the positives poll for up to 1 s (`until`). A wrong
  second creation slower than 50 ms passes.

## Want

- In `__tests__/opre/use_bang/fixtures/app`, more targets that add to the tally if made, named
  only by a `use` in a function and by a `use("…")` expression; the count shows neither made.
- The per-target body test asserts the whole run of posts, so a `$use` from a plain `use` fails it.
- A target with a slow body (one that waits on a reply the test holds back, not a timer), and a
  check that the handler holding `use!` replies before that body finishes.
- The sleeps replaced by an ordering that can't be outrun: message the target directly (which
  waits for its body), then read the count, so any duplicate creation queued before has run.

Done when each of these runs: opre in `npm run test:opre` (part of `npm run test`), per-target on
js, erlang and rust.
