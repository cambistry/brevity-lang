---
created: 2026-12-17
---
# Fix: compile errors still send dependencies to the header

Problem: a dependency is declared with `use` now: a file header takes params only, and a header holding DI is refused (`syntax/file_singleton_header.test.js`). Some compile errors still point to the header:

- `src/validate.js:976`: `'<path>' (bound as '<name>') has no type — declare one in the header, or supply its document via options.remotes`. Reached by a bare `use Remote = "Remote"` with no document (`__tests__/services/dependency_injection.md`).
- `src/public_classes.js:127`: `'<alias>' in '<written>' isn't in the header`.
- `src/parser.js:7662` and `:7686`: `Multiple constructor headers are not allowed — combine all dependencies into a single … header`.

Expect: each names `use` (e.g. `declare its interface with 'use … as { … }'`), or goes, where the header form behind it is gone. Tests asserting these messages change with them.

Found in the correct-code-documentation pass.
