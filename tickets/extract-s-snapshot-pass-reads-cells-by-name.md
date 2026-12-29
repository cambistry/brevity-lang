---
created: 2026-12-24
---
# Extract's snapshot pass should read cells by binding, not by name

Follow-up of `a-closure-construction-is-one-node`, which lowers what a function replays on
(`cellReads`, src/captures.js) once in the front end.

Today: one reader of the name-based rule is left: `captureLiveSnapshots` in `src/extract_passes.js`
(line 58) asks `capturedRefs` (src/codegen/ref_captures.js) whether a snapshot expression reads a
cell, by name. It runs before names are bound (src/names.js), so it can't read `binding`s.

Expect: the snapshot pass reads the bound tree (after `bindNames`, as `lowerCaptures` does), or
its rule moves into the front end beside `cellReads`. Then `capturedRefs` goes, with its name
walk.
