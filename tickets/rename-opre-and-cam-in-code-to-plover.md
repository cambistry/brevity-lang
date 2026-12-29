---
created: 2026-12-17
---
# Rename Opre and CAM in code to Plover

From `correct-code-documentation` (accepted 2026-12-17).

Today (2026-12-17): the prose says Plover (dee92cb5 and that ticket); the code still says Opre and
CAM. That ticket left these "for the code rename", and none was filed.

Expect: the code says Plover too. Whether and when to rename is the user's call.

## In scope (to confirm)

- The `opre/` tool: its directory, `opre.mjs`, `opre.json`, `npm run test:opre`, the jest project.
- `__tests__/cam/`, `__tests__/cam_test/`, `__tests__/opre/`.
- The `cam:` capture key, and `_opre*` helpers in `__tests__/helpers.js`.
- `~/code/kulakanban` runs `opre` by a relative path (memory/workflow.md): a rename breaks it until
  its copy follows.
- Notes keep their names (dated history).
