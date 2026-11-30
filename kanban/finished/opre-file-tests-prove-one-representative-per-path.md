---
created: 2026-11-30
---
# opre's File tests should prove one representative per path

Follow-up to `file-should-be-a-host-actor` and `every-file-on-one-path-reaches-one-representative`
(both `ca1aff62`), from review. This is the fix for the second, rejected from Review on
2026-11-30 (now in Blocked / Rejected): when this lands, it returns to Review in the same commit.

Problem: `__tests__/opre/files/files.test.js` claims that every route to a path reaches one
representative, but it only checks that a write by one route reaches another's `sub`. Each
representative also watches the disk, so those checks pass with one representative per route
too. `opre/file.mjs` does keep one (`byPath`); no test pins it.

Probed 2026-11-30 against the opre host (scratch copy of the fixtures, handlers returning the
File): `app`'s `./config.json` at file level, `two`'s `../app/config.json`, and `app`'s
`/config.json` and `./config.json` bound in a function all reply `File:1`.

Want:

- **An identity test:** `app` and `two` each return their File's address (`@where = () -> config`),
  `writer.mjs` reports the address it was given, and a handler names the path from the app's
  root. All reply the same address. No timing involved.
- **`path` from the asker's root:** the representative keeps the root of the first app to name
  it, and `path` is computed from that (`meta` in `opre/file.mjs`), so `two` gets `app`'s path.
  `path` is from the root of the app that asks. Test it from `two`.
- **`created_at`** gets a test beside `modified`.

Bugs the probe hit, fixed here so the identity test passes:

- **An address replies bare:** a File returned from a handler replies `re: ["File:1"]`, not
  `#<File:1>`; returned from a local, with no `ty`.
- **`@rooted = () -> File("/config.json")` replies `ex: {rooted: "error"}`;** bound first
  (`f = File(…); return f`) it works.

Also, in the same test file:

- Literal ids and messages, as `__tests__/opre/messaging/messaging.test.js` writes them: no `ask`
  wrapper counting ids.
- Each `it` stands alone: no expected content left over from the one before.
- No fixed sleeps (`settle`, 50 ms) where a reply or a condition can be waited on.

Related: the untyped replies these tests expect (`@read` and `@meta` with no `ty`; `write!`'s
args with none, from the program and from `writer.mjs`) belong to
`find-op-and-re-that-travel-without-ty`.

Done when the identity test, the second app's `path` and `created_at` pass, the two bugs are
fixed with their own tests, on js (opre) and in `__tests__/services/file.fs.test.js` on every
target where the bug is in codegen.
