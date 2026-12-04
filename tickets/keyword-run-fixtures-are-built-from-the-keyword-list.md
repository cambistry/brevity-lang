---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/86eeffccf1ed3b0eeefde16c5a73e675e9ce32ba
---
# The keyword tests' run fixtures should be built from the keyword list, not written out

The fix for `every-keyword-in-every-name-position`, rejected from Review on 2026-12-01: its
compile-time cases iterate `KEYWORDS` (`it.each(keywords)`), but the runtime describe in
`__tests__/syntax/keyword_names.test.js` ("a keyword's inflected names, keys and members, run")
writes each keyword out by hand: twelve `@kw = (n Integer) -> n + K` in `C`, twelve again at file
level, twelve-key replies in `@byName` and `@members`, and a wire step per keyword. A keyword
added to the risky set, or a typo in one line, isn't caught by construction.

Want: one list in the test, the runtime keywords (`over`, `set`, `update`, `new`, `as`, `true`,
`false`, `null`, `self`, `class`, `base`, `super`, as decided for the ticket), and every part of
the fixture and every expected reply built from it:

- the `@kw` declarations in `C` and at file level, each with its own offset;
- `@byName` and `@members`' reply objects, and their expected `re`;
- the wire steps (`op: [[0], kw]`), one per keyword.

Hand-written parts that test one specific thing (`Entries`' own `set` and `update` beside
`@set` / `@update`, `#if`, the keys, `Svc.over()`) can stay literal.

The user asked for this (2026-12-01): an exception, for this test, to the rule against sources
assembled from pieces (`memory/testing.md`), since the point is that the source follows the list.

Also: `@byName`'s expected reply has no `ty` (`{ re: [{ over: 1, … }], to: 'c' }`), a named reply
of known Integers. Either it gains its `ty`, or it's listed for `find-op-and-re-that-travel-without-ty`.

Done when the runtime describe's keyword parts come from the one list, it passes on js, erlang
and rust, and `every-keyword-in-every-name-position` returns to Review with it.
