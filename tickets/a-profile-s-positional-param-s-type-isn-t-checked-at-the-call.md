---
created: 2026-12-20
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-profile-s-positional-param-s-type-isn-t-checked-at-the-call
---
# A profile's positional param's type isn't checked at the call

Follow-up of `a-class-profile-s-bare-positional-type-is-read-as-a-param-name`.

```brevity
use Thing = "./thing" as (Integer) -> *{ get () -> (value: Integer) }

@go = { Thing("x").get() }
```

compiles on js, erlang and rust; a named key's type is checked (`use … as (a: Integer)`,
`Thing(a: "x")` is refused "constructor arg 'a': expected Integer, got Text"). Want: a positional
arg checked against the profile's type, refused the same way, on every path that reads a profile
(a `use`, a coercion `Raw as (…) -> *{…}`, a param typed by a profile).

Also: `(@N) -> *{ … }` as a profile entry is refused "'N' isn't in scope — the public class is
'@N'", which contradicts itself. Say what's wrong with it.

## Done

`validateConstructorCall` (`src/validate.js`) checks a positional arg by its place, as it checks a
named one by its key. It reads a name's type as well as a literal's, judged assignable to the slot (a shape to a `Tuple`, as `div(data: d)` in `html/element.dom` gives). That covers a `use` and a
coercion. A param typed by a profile was never checked: a pass (`checkProfileParamCalls`) checks
its calls against the profile. Its entries are encoded in the file's scope as a `use`'s are
(`<key>Profile`, `src/parser_types.js`).

Two neighbours fixed on the way:
- A named positional entry (`(seed Integer)`) was read as a named one, so `Thing(4)` was refused.
  It's taken by its place or by its name. Both spellings are in tests already: `k(4)` in
  `classes/actor_value`, `Store(name: n)` in `classes/remote_class_in_lambda`.
- `(@N)` was refused with a self-contradicting message: a bare `@N` entry was read as a published
  param, its `@` dropped. It's the type `@N`, as in `(n @N)`.

Tests: `__tests__/classes/dependency_injection.test.js`, "explicit form — class arg validation".

### Probed

Compiled with the js target; validation is shared by every target. `main` is 0c6eea833.

| Shape | main | branch |
|---|---|---|
| `use … as (Integer)`, `Thing("x")` | compiles | refused: arg 1, expected Integer, got Text |
| `Thing(3)` | compiles | compiles |
| coercion `Raw as (Integer) -> *{…}`, `T("x")` | compiles | refused: arg 1 |
| param `k (Integer) -> *{…}`, `k("x")` | compiles | refused: arg 1 |
| param `k (seed Integer) -> *{…}`, `k("x")` | compiles | refused: arg 'seed' |
| `(Integer, Text)`, `Thing(1, 2)` | compiles | refused: arg 2, expected Text |
| `(Integer)`, `Thing(s)`, `s Text` | compiles | refused: arg 1 |
| `(seed Integer)`, `Thing(4)` | refused: "Expected 0 positional" | compiles |
| `(seed Integer)`, `Thing("x")` | refused: "Expected 0 positional" | refused: arg 'seed' |
| `(seed Integer)`, `Thing(seed: 4)` | compiles | compiles |
| `(seed Integer)`, `Thing(seed: "x")` | refused: arg 'seed' | refused: arg 'seed' |
| param `k (seed Integer) …, s Text`, `k(s)` | compiles | refused: arg 'seed' |
| `use … as (@N)`, declared only | refused: "'N' isn't in scope — the public class is '@N'" | compiles |
| `use … as (@N)`, `Thing(3)` | refused: as above | refused: arg 1, expected @N |
| param `k (@N) -> *{…}`, `k(3)` | compiles | refused: arg 1, expected @N |

The classes/ tests pass on js, erlang, rust and browser. Not probed: an optional or defaulted
profile entry, a rest entry, an arg whose type comes from a call's reply.
