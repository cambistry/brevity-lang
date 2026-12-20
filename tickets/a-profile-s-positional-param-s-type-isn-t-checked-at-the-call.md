---
created: 2026-12-20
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
