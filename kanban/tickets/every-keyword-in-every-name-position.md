---
created: 2026-12-01
---
# Every keyword should be tested in every name position, from the live list

The fix for `keywords-can-t-be-bare-names-inflected-forms-must-work` (`a4f35ad8`), rejected from
Review on 2026-12-01: its tests try one or two keywords per case (`over`, `if`, `@update`), not
all of them. When this lands, that ticket returns to Review in the same commit. Merges
`a-keyword-after-a-dot-is-a-member-name`.

Rules (decided, the user): a keyword reserves only its bare name; its inflected forms (`@kw`,
`#kw`) are ordinary names, so is a key (`kw:`), and so is a member after a dot. No exceptions:
`@true`, `@null`, `@self`, `@new` and `@class` aren't pretty, but they're legal.

Want: tests driven by `KEYWORDS` (exported by `src/lexer.js`), so a keyword added later is
covered without editing them. For every keyword:

- **Bare, an error naming it** (compile-only): as a function, a cell, a typed cell, a local, a
  param, a type, and a `:name` destructure, with the messages `keyword_names.test.js` has today.
- **`@kw`:** declared, called as `@kw(…)`, and answering on the wire as `kw`.
- **`#kw`:** declared and called as `#kw(…)`.
- **Keys:** `kw:` in a reply, and a named param `(kw: n T)`.
- **Members** (from `a-keyword-after-a-dot-is-a-member-name`): after a `.`, a member read, call
  (`!` and `.` forms included) and write on an actor that publishes `@kw`. Today only built-in
  method names and `update` parse there (`_isMethodKeyword`, `_isUpdateMember` in
  `src/parser.js`). `class.x` and `self.x`, a keyword before a dot, are unchanged.

Check: keywords that also name an intrinsic (`set`, `update`, `new`, `as`): codegen names some of
its own handlers after them (`f.name === 'update'`, the `$update` / `$set` arms, `intrinsicArm`).
`@update` beside a cell's `$get` works on every target; beside the cell's own `$update` is still
to check. A real collision is a design question for the user before this lands.

Testing: the runtime cases go in one actor generated from `KEYWORDS` (one Rust build), with an
`it` per keyword. An exception, approved for this case, to the rule against sources assembled
from pieces: the point is that the source follows the live list.

Done when every keyword passes every case above on js, erlang and rust, and the existing
one-keyword cases in `__tests__/syntax/keyword_names.test.js` are folded in.
