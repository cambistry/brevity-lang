---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/47a3b3fa0571684cc0b455305e9a4cf202dcf218
---
# Fix: the bv lists test "it counts each change to a list" fails now and then

`kanban/bv/__tests__/lists.test.js`, "it counts each change to a list, on disk or through it",
fails about one board run in three, on main: writing one list file should raise
`Lists.changes` by exactly 1, and sometimes it doesn't. The failure shows only as "Test suite
failed to run: TypeError: Do not know how to serialize a BigInt" — jest's worker can't send
back an assertion message holding BigInts, so the file's 7 tests vanish from the count (181 of
188) and the real values are lost.

Suspects: a watch event from an earlier test's write (place, remove) arriving after `before` is
read, despite the 100 ms wait; or one write heard twice (opre/dir.mjs dedupes by version, but a
names change and a content change are separate pushes). Find which; if a write can count
twice, that's the bug, not the test.

Also: make a failing BigInt assertion readable (compare as strings, or a serializer), so the
next flake says what it saw.
