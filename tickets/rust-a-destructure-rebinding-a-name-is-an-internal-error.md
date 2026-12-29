---
created: 2026-12-28
commit: https://github.com/cambistry/brevity-lang/compare/main...t/rust-a-destructure-rebinding-a-name-is-an-internal-error
---
# Fix: Rust: a destructure rebinding a name is an internal error

From `the-lowered-tree-carries-each-dynamic-arg-s-and-untagged-reply-s-wire-tag` (2026-12-28),
on `main` too.

Problem:

```brevity
g = () -> { return 3, 4 }
@f = {
  b, c = 1, 2
  b, e = g()
  return b + c + e
}
```

js and erlang compile it; rust throws "internal: a value reached rust codegen with no type". It
goes unseen: `__tests__/operators/assignment.test.js` holds it in a `compileSource` case ("a rebind
keeps the name's type … fine"), compiled on one target.

Expect: rust compiles it, as js and erlang do.

Tests: a runtime case of it in `operators/assignment.test.js`, on every target.

## Rechecked (2026-12-29, `main` 22b94877c)

`main` the same: js and erlang compile it, rust throws. The one bug of its group that is rust's alone, so
it follows the front end's tickets.

## Done

On the parent's branch, `t/every-name-and-call-has-its-type`, as its own commit.

- The cause was the front end's, not rust's: `lowerDestructure` (src/as_check.js) reads each slot of a
  call's reply into a local (`asraw1_b`) typed by `item.declares`, which a name the destructure rebinds
  has none of, so the local's read had no type; js and erlang never read it. It's typed by the slot
  (`slotTy`), as a new name's is.
- Found readying it: the mutation test's sample, drawn from the tests' sources, met
  `@g = (f (Integer) -> (Integer)) -> { return f= (1) }`, which compiled, on `main` too: a param of a
  function type rebound to a value. `bindName` (src/validate.js) refuses a value of no function kind
  for a function's name, with the rebind's message. A local function's name rebound is a path that
  check never reaches: filed, `fix-a-local-function-s-name-rebound-is-unchecked` (Exterminate).

Tests: `__tests__/operators/assignment.test.js` (the rebind replied, every target);
`__tests__/front/destructure/rebind_from_a_reply.front.test.js` (the rebound name's slot typed);
`__tests__/front/operators/assignment.front.test.js` (the function-typed param rebound, refused).

### Probed

Each `@go` run, js / erlang / rust, replying 9 (7 where two names rebind, 11 for the named slots).

| Shape | `main` | branch |
|---|---|---|
| handler: `b, e = g()` rebinding `b` | ✓ ✓ ✗ internal | ✓ ✓ ✓ |
| file function | ✓ ✓ ✗ | ✓ ✓ ✓ |
| a class's function | ✓ ✓ ✗ | ✓ ✓ ✓ |
| lambda | the value ✓ ✓, rust ✗ | ✓ ✓ ✓ |
| named slots, `:a, :k = h()` rebinding both | ✓ ✓ ✗ | ✓ ✓ ✓ |
| a param rebound by the destructure | ✓ ✓ ✓ | ✓ ✓ ✓ |
| both names rebound | ✓ ✓ ✗ | ✓ ✓ ✓ |
| from another actor's call, `c.two()` | ✓ ✓ ✗ | ✓ ✓ ✓ |

The lambda's reply is a List, tagged `['%t', 'List', 'Integer']`; the probe expected `'Integer'`, so its row
reads by the value. Not probed: a typed item rebinding (`b Integer, e = g()`).

