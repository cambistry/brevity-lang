---
created: 2026-12-07
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-lone-type-pattern-param-takes-no-parens
---
# A lone type pattern param takes no parens

Design: `notes/a-type-s-block-is-a-singleton-2026-12-07.md`.

A function whose one param is a type pattern takes it without parens, as a lone bare name does
(`x -> …`):

```brevity
@body = self(t) -> { … }
product = Point(a, b) -> a * b
```

Today `T(x) -> …` fails: `T(x)` is read as a call, then "Expected a line break … got '->'". A
call followed by `->` is never valid, so the parser takes `Name(…)` (and `self(…)`) followed by
`->` past its matching `)` as the param. With other params, or a name for the whole
(`(d self(t))`), the parens stay. Check a trailing lambda after a call
(`List.map(xs) T(a) -> …`): a call beside a pattern, which the parser must read as the call and
its lambda. Tests on js, erlang and rust.

## Decision (2026-12-07)

`Name(…) ->` is done here. `self(t) -> …` goes with `self-in-a-type-s-block-is-the-type`, which
makes `self` name the type in its block: until then `self` isn't a name `typePatternAt` reads.
