---
created: 2026-12-08
---
# Investigate: every name is typed

Direction in `notes/every-name-is-typed-2026-12-08.md`: every name has a static type, written,
its value's, its callers', or where its function is passed; `Anything` only written; nowhere
else, a compile error. "Unknown" is never a state a pass meets.

Investigate and report, no code:

- Where the compiler meets an untyped name today, and what each pass does with it (a skipped
  check, a `Value`, a missing `ty`, null): src/validate.js, src/call_types.js, src/type_infer.js,
  src/as_check.js, each target's codegen. Which fallbacks go when unknown can't happen.
- What refusing an untyped name breaks: count the tests and the board's code (`kanban/bv`) that
  compile today only with one, by kind (a param, a lambda's param, a bind, a destructure item).
- Callers typing a private function's params: what's there (`over`'s lambda param, call-site
  return typing) and what's missing, recursion included.
- The note's open questions, each with a recommendation: callers that disagree, a function no
  caller reaches, actor and function binds, recursion.

Out: the split into build tickets, which follows the report.
