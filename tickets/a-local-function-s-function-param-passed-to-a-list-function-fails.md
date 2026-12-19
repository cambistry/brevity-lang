---
created: 2026-12-18
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-local-function-s-function-param-passed-to-a-list-function-fails
---
# A local function's function param passed to a List function fails

Found reviewing `rust-a-lambda-passed-to-a-local-function-s-function-param-doesn-t-build`
(2026-12-18). On `main` (2bfac507) and that branch alike.

```brevity
@passOn = (k Integer) -> {
  g = (h (Integer) -> (Integer), n Integer) -> List.map([n], &h)
  return g((x Integer) -> x + 1, k)
}
```

Sent `4`: js and erlang reply `ex: { passOn: "error" }`; rust's compile throws `rust: a map's
function has no value to map to`. Written `List.map([n], h)`, the compile error is `'map' requires
a function reference — use &h`.

## Want

- A function param passed on to a List function replies `[5]` on every target: given a lambda,
  given `&f`, in a local function and in the actor's own function.
- A runtime test, every target, beside `__tests__/functions/local_function_param.test.js`.

## Done

A param given a lambda or `&f` holds the function's address (`#<:passOn:@0>`, `#<:~f>`). Passed on
to a List function, each target now calls it through that value, as a call `h(n)` does:

- **js:** a List function's fallback (`genLambdaAwareFnArg`) called the value as a JS function;
  an address is sent to (`#selfSend`).
- **erlang:** a map's and a reduce's `FnRef` fallback took the name for a fun; `erlCallValue`
  sends to an address, or calls a fun.
- **rust:** a map's and a reduce's held-function path took only lifted locals
  (`lambdaVarNames`); a name typed as a function takes it too. The typed bind's inliner
  (`handleTypedAssign_ActorFnCall`) inlined a function arg's calls but didn't bind the arg, so a
  filter's or a find's lowered lambda read an unbound `p`; it's bound to its value, as the
  statement inliner already does. `rustInlineTypedValue` reads a fold's Value as the bind's type
  (`r Integer = reduce(…, &h)` in an inlined body), as a branch's typed bind does.

Test: `__tests__/functions/local_function_param.test.js`, "passed on to a List function, a map, a
reduce, a filter and a find…", every target: a lambda and `&f`, by a local function and by the
actor's own.

### Probed

| Shape | `main` js / erlang / rust | branch js / erlang / rust |
|---|---|---|
| the ticket's: local `g` passes `&h` to `List.map`, given a lambda | `ex: error` / `ex: error` / compile throws | `[5]` (wire: `5`) on all |
| the same given `&f` | as above | `12` on all |
| the actor's own function (`mapAll`) passing `&h` to `List.map` | as above | `5`, `12` on all |
| `reduce(0, [n, n], &h)` in a typed bind of a local function | not probed on main; branch's first cut didn't build on rust (E0308) | `44`, `8` on all |
| `List.filter(…, &p)`, `List.find(…, &p)` in an inlined function | js, erlang compile; rust E0425 (`p` unbound) | `[5, 5]` on all |
| `h(n)` called in the body, a bind of it (the file's existing tests) | as on main | unchanged |

`List.sort` given a function by name is refused on `main` and the branch alike, saying the name
isn't defined: filed, `list-sort-given-a-function-by-name-says-the-name-is-not-defined` (To Do).
