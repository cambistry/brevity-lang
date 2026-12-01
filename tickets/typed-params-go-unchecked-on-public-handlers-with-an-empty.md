---
created: 2026-11-02
---
# Fix: typed params go unchecked on public handlers with an empty body

**Problem:** src/as_check.js skips the param check when a public handler's body is empty, because a trailing check would become the reply. On JS and Erlang, a wrong value in a typed param then goes unnoticed. Rust's decode still fails, and so does JS's for Integer.

**Done when:**

- @f = (x Text) { } receiving a wrong value fails the same way on all three targets.
- The handler's reply is unchanged when the value is right.

## Done (2026-11-29)

- `src/as_check.js` `checkParams` puts the param checks in a body of only its params too. They
  are binds, so the reply is unchanged (`re: []`). js and erlang accepted a wrong value; rust's
  decode already failed it. Every target now replies `ex: { f: 'as Text: got Integer' }`.
- Tests: `__tests__/types/empty_body_param_check.test.js` (every target).
