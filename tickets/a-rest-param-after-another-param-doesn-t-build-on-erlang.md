---
created: 2026-12-15
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-rest-param-after-another-param-doesn-t-build-on-erlang
---
# A rest param after another param doesn't build on erlang

A regression, found rechecking `a-rest-param-after-another-param` on `main` (7be6f761),
2026-12-15. Erlang replied before; now erlc refuses the module ("variable 'S_pos' is unbound",
"variable 'Xs' is unbound"). js replies `ex error` and rust `ex unhandled`, that ticket's own bug.

```brevity
@guarded = (n Integer, ...xs) -> {
  if n > 0 { return xs }
  return 0
}
```

Want: it builds on erlang again, and replies as `a-rest-param-after-another-param` wants once that
is done. Likely changed by the one typing pass (0921876c). A runtime test on every target.

## Done

- **It builds on erlang:** `a-rest-param-replied-whole` (landed) binds the rest's variable.
- **The call is taken on every target.** Erlang and rust refused `[0, "x"]` (`unhandled`): their
  tag check took no args past a handler's params, the rest's included. A handler with a rest
  param is matched by the tags of the params before it, and what comes after them, named args
  among it, is the rest's: rust `match_types_positional_rest`, erlang
  `match_types_positional_rest/3`, js `_matchTypes(…, rest)`. js checked no tags at all for a
  handler with a rest param ("the universal matcher"), so a mistyped first arg reached the body
  and failed in `as`; it is `unhandled` now, as on the others.
- Test: `__tests__/functions/rest_param_after_param.test.js` (js, erlang, rust, browser).
- What the rest holds when it's read (`n > 0`) stays `a-rest-param-after-another-param`'s.

### Probed

`main` is e3078268f.

| Shape | js main | js branch | erlang main | erlang branch | rust main | rust branch |
|---|---|---|---|---|---|---|
| guard, `n <= 0`, `[0, "x"]` | 0 | 0 | unhandled | 0 | unhandled | 0 |
| three args, `[0, "x", "y"]` | 0 | 0 | unhandled | 0 | unhandled | 0 |
| a named arg after, `[0, { k: "x" }]` | 0 | 0 | 0 | 0 | unhandled | 0 |
| the first arg mistyped, `["a", "x"]` | `ex: as Integer: got Text` | unhandled | unhandled | unhandled | unhandled | unhandled |
| a tail reading `n` (`-> n`), `[3, "x"]` | 3 | 3 | unhandled | 3 | unhandled | 3 |
| a class's function, called in-process | 0 | 0 | 0 | 0 | 0 | 0 |
| guard, `n > 0`, `[1, "x"]` (the rest read) | `re: ["x"], ty: ["Text"]` | same | unhandled | `"x"` | unhandled | `"x"` |

- The last row is `a-rest-param-after-another-param`'s: it now replies the args after the params
  on erlang and rust, and js replies a one-slot tuple uncollapsed. Reported in chat for that ticket.
- Not probed: a rest after a param with a default (the guard takes `match_types_positional_min`
  there, unchanged).
