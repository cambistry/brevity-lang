---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/0c7ac07dba309900f33d8e03add1e0439e0ab9af
---
# Review entire test suite for unneeded wrapper functions around test subjects 

Preference is to exercise the feature directly from Opre, rather than through a public interface function.

Obviously, this only applies to testing public functions and members.

But: when the purpose of the public hook function is to simply query something, the `test` key should be preferred.

## Decision (2026-12-04)

The goal is readability: no level of mental indirection between a test and its subject.

- **A private or protected function under test is called with the `test` key**, not through a
  public wrapper: `{ test: { op: [[5], '~double'], ty: [['Integer']] } }` (a protected one is
  `#name`).
- **A hook that only reads a cell is a `test.get`** (`{ test: { get: '~n' } }`, a child's cell
  with `target`).
- **No change where the public function is what's tested**, or where the call from inside the
  actor is (local calls, chains, class methods, lambdas).
