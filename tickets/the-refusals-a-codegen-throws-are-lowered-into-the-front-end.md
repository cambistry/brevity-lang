---
created: 2026-12-26
---
# The refusals a codegen throws are lowered into the front end

Follow-up of `split-pre-codegen-tests-into-front-test-files` (its review, 2026-12-26).
notes/codegen-decides-nothing-2026-12-22.md: a language rule is decided once, in the front end.

That ticket kept five refusals' tests with the targets, because a codegen throws them, not the front end:

- a declared actor as a value with no `fileName` (`actor_value`, `self_class`);
- a default cycle (`params`, `delimited_form`);
- a put to a non-ref (`ref`);
- a set of a non-ref scalar (`set`).

Want: each refusal decided once before codegen, its codegen copies gone, and its tests moved to the
file's `.front.test.js` as the split moved the rest. notes/front-tests-beside-their-sources-2026-12-26.md's
decision 2 then loses its "until lowered" clause.

## Merged (2026-12-28, the user)

Into `codegen-s-refusals-are-the-front-end-s`: the same refusals.
