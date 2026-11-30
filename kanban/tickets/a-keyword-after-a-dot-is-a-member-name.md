---
created: 2026-11-30
---
# A keyword after a dot should be a member name, for every keyword

Decided (the user, 2026-11-30), from `keywords-can-t-be-bare-names-inflected-forms-must-work`.

Today: after a `.`, only some keywords parse as a member: the built-in method names (Text,
Blob, List, Math) and `update` (`t.update!(…)`, src/parser.js `_isMethodKeyword`,
`_isUpdateMember`). Any other keyword there is a parse error, so a published `@over`, `@if` or
`@set` can't be called as `x.over()`.

Want: after a `.`, every keyword (src/lexer.js `KEYWORDS`) is a member name, read, called (`!`
and `.` forms included) and written as any name is. The dot rules out the keyword's own syntax,
and no keyword has a meaning after a dot, so there is no exception. `class.x` and `self.x`, a
keyword before a dot, are unchanged.

Check: the keywords that also name an intrinsic (`set`, `update`, `new`, `as`) as a published
function, `@update` above all (the user, 2026-11-30: "even @update should work on an actor.
Maybe."). Codegen names some of its own handlers after them (`f.name === 'update'`, the
`$update` / `$set` arms, `intrinsicArm`), so `@update = …` and `x.update()` may collide with the
cell's `$update`. Either they work as any name does, or the collision is a design question for
the user before this lands. Probed in `keywords-can-t-be-bare-names-inflected-forms-must-work`:
`@update` declared, called by name and over the wire (`update`) works on every target, beside a
cell's `$get`; the cell's own `$update` beside it is still to check.

Done when: a test goes through every keyword in `KEYWORDS`, as a member read, call and write on
an actor that publishes it as `@keyword`, on every target. A keyword added to `KEYWORDS` later
is covered by the test without editing it.
