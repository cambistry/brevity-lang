---
created: 2026-12-29
---
# Fix: a function an actor in the file hands out can't be called back

Problem: each value goes out at its right address, and a request to it from outside is `unhandled`, on
every target.

```brevity
Box = () -> *{
  @mk = {
    g = ((x Integer) -> x + 10, else -> 0)
    return &g
  }
}
b = Box()
@boxed = { return b.mk() }

A = actor {
  h = { 5 }
  @give = { return &h }
}
@given = { return A.give() }

use S = "/model/s" as { f (() -> (Integer)) -> (Integer) }
K = () -> *{ @k = () : Integer -> S.f(() -> 9) }
kk = K()
@passed = () : Integer -> kk.k()
```

| | Goes out as | Called back | Expect |
|---|---|---|---|
| `boxed` | `#<:~Box:1:mk:@0>` | `{ '@0': 5 }` | `15` |
| `given` | `#<:~A:~h>` | `~h` | `5` |
| `passed`, an arg to `S` | `#<:~K:1:k:@0>` | `@0` | `9` |

## Expect

- **A request at a root path naming an actor in the file is a call there,** admitted to a lambda's address,
  or to a function whose value has left the file: "a call through the value reaches the function"
  (notes/functions-as-values-2026-11-27.md; notes/a-function-passed-out-is-called-back-2026-12-18.md). The file's own
  are answered so today (`&own`, then `~own`: `6`).
- **Any other naming that actor is unhandled:** a private function never handed out, an address nothing
  answers. Never another function of its name.

Tests: a runtime test of each row on every target, and `passed` through opre.

## Merged from

- `a-request-to-an-instance-s-function-value-runs-the-file-s-lambda`
- `a-lambda-an-instance-hands-out-of-the-file-goes-out-unrooted`
- `a-handed-out-private-function-called-from-outside-the-file-is-unhandled`

Each holds its own history, probes and send-backs. What is listed above was rechecked on `main`
(6e6837d42, 2026-12-29), but where it says otherwise.

## Branches to draw on

Kept for whoever works this (the user, 2026-12-29). They are from before the tree restructure, so likely to
conflict: read them (`git diff main...origin/t/<slug>`) and take what holds, rather than rebasing. They are
deleted when this ticket lands, not before.

| Branch | Commit | Holds |
|---|---|---|
| `t/a-request-to-an-instance-s-function-value-runs-the-file-s-lambda` | `725c1c52f18f` | `__tests__/cam/rooted_requests.test.js`, `src/codegen/erlang/preambles.js`, `src/codegen/erlang/program.js`, `src/codegen/javascript/classes.js`, `src/codegen/rust/handlers.js`, `src/codegen/rust/program.js` |

## Done

On `t/a-function-value-reaches-the-function-it-names`, this child's commit, on `main` 45ea535e2. Drawn
from `t/a-request-to-an-instance-s-function-value-runs-the-file-s-lambda` (725c1c52f), its erlang and rust
routes taken as they were.

- **A request from outside at a root path naming an actor in the file is a call there** (its op is that
  address's last token): a lambda's address, or a function whose value has left the file, is called in
  the actor holding it, its reply sent back from that address. js does it in the file actor's receive
  (`_rootedHeld`, then `_callRooted`), erlang in `bv_route_held_` (`_bv_fn`, read by `bv_wire_from_`),
  rust in `bv_rooted_request` (in a file with actors in it), which tags the reply of a call made there
  (`bv_tags_out`).
- **Any other function of that actor is unhandled**: one never handed out (`~k`), an address no
  function answers (`:~Box:1:nope:@0`). On js, a lambda's address no arm answers goes on to the actor,
  routed as any request, so a hole's (`:~Shown:1:@0`) is answered as before.
- **`passed`** replies `9`. The lambda already went out at the instance's root path; the route above is
  what was missing.

Tests:
- `__tests__/cam/rooted_requests.test.js`: each row, the file's own, and the refusals
- `__tests__/wire/rooted_callback`: `passed`, from `/model/m` and through the root, on every target

The functions in the cam test have declared replies. With inferred ones (`h = { 5 }`), an inner actor's
and an instance's value goes out typed `re: []`: filed as
`fix-a-value-of-a-function-with-an-inferred-reply-is-typed-as-replying-nothing`.
`S.w!(() -> { return 4 })` errors from the file's actor as much as from an instance, and isn't one of
these rows: filed as `fix-a-lambda-that-writes-nothing-given-to-another-file-s-writing-param-errors`.

### Probed

Before this child (08223cf3a) → with it, on js, erlang and rust alike:

| | before | with it |
|---|---|---|
| `boxed`, then `{ '@0': 5 }` at `:~Box:1:mk:@0` | `ex: { '@0': 'unhandled' }` | `15` |
| `given`, then `~h` at `:~A:~h` | unhandled | `5` |
| `passed` | `ex: { passed: 'error' }` (rust panics) | `9` |
| `~k` at `:~A:~k`, never handed out | unhandled | unhandled |

## Sent back from review (2026-12-30)

Reviewed at 1fb889334. Routing is right everywhere (each instance's capturing lambda, a class
function's lambda, a private function one instance hands out, an instance held by an instance); two
replies on the new route are wrong (`main` answered `unhandled` to all).

```brevity
Box = (n Integer) -> *{ @cap = { return (x Integer) : Integer -> x + n } }
A = actor {
  c *Integer = 0
  inc! = () -> { c <- c + 1 }
  @give = { return &inc! }
}
```

| Request | js | erlang | rust |
|---|---|---|---|
| `{ '@0': 5 }` at `:~Box:1:cap:@0` | `re: 6, ty: 'Integer'` | the same | `re: 6`, no `ty` (declared `: Integer` too) |
| `'~inc!'` at `:~A:~inc!` | `re: '#<:>', ty: '*'` | `re: '#<:~A>', ty: '*'` | `re: 'a_singleton/1'`, no `ty` |

Rust's `bv_rooted_request` takes `wire_tag` / `last_self_ty`, which `send_to_owner` sets for neither.
Structure (nit): the admission rule (a last token starting `@`, fn-out membership, a hole falling
through) is string-read in three runtimes.

1. Tag the reply on rust's rooted route.
2. A handed-out writer's self reply is its actor's address, typed `*`, on every target.
3. Both in `rooted_requests.test.js`.

## Done again (2026-12-30)

A fixup of this child's commit on `t/a-function-value-reaches-the-function-it-names` (fe3adc73a).

1. **Rust tags the reply on the rooted route.** A class's lambda arm kept its reply's tags in its
   closure and dropped them (`let (_lre, _, _)`, src/codegen/rust/handlers.js); it hands them on
   (`wire_tag`) to a caller that takes them (`bv_tags_out`), so `{ '@0': 5 }` at `:~Cap:1:cap:@0`
   replies `re: 6, ty: 'Integer'`.
2. **A handed-out writer's self reply is its actor's address, typed `*`.** The call runs in the
   actor the address reaches; a reply that is that actor goes out at the address it was reached by:
   rust's `bv_rooted_request` (a handle of the owner's class, or the owner, read as the actor,
   tagged `*`), js's file actor (a reply `#<:…>` of the held actor's own, put under its root path).
   Erlang already replied `#<:~A>`.
3. `rooted_requests.test.js`: a third case, `capped` then `@0` at its address, and `giveInc` then
   `~inc!` at `:~A:~inc!`, on every target.

Left as the review's nit: the admission rule (a last token starting `@`, fn-out membership, a hole
falling through) is still read from the address in three runtimes, and the self reply's rooting is
now in js's and rust's (erlang's was there). Both are runtime reads of a routed address, not a
compiled decision; a front-end form for them waits on the address arms being lowered.

### Probed

| Request | js | erlang | rust | browser |
|---|---|---|---|---|
| `{ '@0': 5 }` at `:~Cap:1:cap:@0` | `re: 6, ty: 'Integer'` | the same | the same (was no `ty`) | the same |
| `'~inc!'` at `:~A:~inc!` | `re: '#<:~A>', ty: '*'` (was `#<:>`) | the same | the same (was `a_singleton/1`) | the same |
| `cam/`, closures, lambda, held and self tests (1196 off js; js 5113) | pass | pass | pass | pass |
| wire `rooted` | pass | | | |

## Sent back from review (2026-12-30, second)

Reviewed at fe3adc73a. The rust tags and the singleton's writer are right; a writer an **instance** hands
out, called back, replies its address under a different tag on each target.

```brevity
Cap = (n Integer) -> *{
  c *Integer = 0
  inc! = () -> { c <- c + 1 }
  @give = { return &inc! }
  @count = { return c }
}
k = Cap(1)
@gave = { return k.give() }
@count = { return k.count() }
```

```
→ { id: '5', op: 'gave', fr: 't' }
← { id: '5', re: '#<:~Cap:1:~inc!>', ty: ['%f', { re: [], writes: true }], to: 't' }
→ { id: '6', op: '~inc!', to: ':~Cap:1:~inc!', fr: 't' }
main, every target  ← { id: '6', ex: { '~inc!': 'unhandled' }, fr: ':~Cap:1:~inc!', to: 't' }
branch js           ← { id: '6', re: '#<:~Cap:1>', ty: ':*', fr: ':~Cap:1:~inc!', to: 't' }
branch erlang       ← { id: '6', re: '#<:~Cap:1>', ty: ':~Cap', fr: ':~Cap:1:~inc!', to: 't' }
branch rust         ← { id: '6', re: '#<:~Cap:1>', ty: '*', fr: ':~Cap:1:~inc!', to: 't' }
→ { id: '7', op: 'count', fr: 't' }
branch, every target ← { id: '7', re: 1, ty: 'Integer', to: 't' }
```

The instance's own public writer, asked directly, replies `:~Cap` on every target, `main` and the branch:

```brevity
Cap = (n Integer) -> *{
  c *Integer = 0
  @bump! = { c <- c + 1 }
}
k = Cap(1)
@made = { return k }
```

```
→ { id: '2', op: 'bump!', to: ':~Cap:1', fr: 't' }
← { id: '2', re: '#<:~Cap:1>', ty: ':~Cap', fr: ':~Cap:1', to: 't' }
```

The tag is chosen in each runtime's rooted route (js's file actor, erlang's `bv_route_held_`, rust's
`bv_rooted_request`), so they differ: a value's wire tag decided three times (memory/compiler.md, one rule
decided once).

Before readying again (a fixup of this child's commit on `t/a-function-value-reaches-the-function-it-names`):
1. An instance's handed-out writer, called back, replies its address tagged as the instance, `:~Cap`, as its
   public writer asked directly does, on every target. The singleton's (`:~A:~inc!`) stays `*`.
2. The tag from one place, the one a direct writer's self reply takes, not chosen on each rooted route.
3. `gave`, then `~inc!` at `:~Cap:1:~inc!`, in `__tests__/cam/rooted_requests.test.js`, every target, replying
   `re: '#<:~Cap:1>', ty: ':~Cap'`.

## Done again (2026-12-31)

A fixup of this child's commit on `t/a-function-value-reaches-the-function-it-names` (5812d8be6).

1. **An instance's handed-out writer, called back, replies its address tagged as the instance, `:~Cap`,** as
   its public writer asked directly does, on every target; the singleton's (`:~A:~inc!`) stays `*`.
2. **The tag from the direct path's own place,** not chosen on the rooted route:
   - js: the tag a published actor's every message out carries is `#_localTy` (the `localTy` that
     `#_publishAt`'s binding had inline); the rooted route reads its reply's tag through it, by the actor's
     published tag and address, or those it was born with (`#_bornAddr`) when it isn't published yet.
   - rust: an instance's self is tagged `bv_addr_class` of its address, the function the direct path's
     self-return takes; the singleton keeps its handle's tag.
   - erlang: its rooted route already delivers the call to the actor as any request to it
     (`bv_route_held_`), so its reply goes out the direct path's way. Unchanged.
3. **Test:** `gave`, then `~inc!` at `:~Cap:1:~inc!`, then `count`, in `__tests__/cam/rooted_requests.test.js`.

### Probed

| What | js | erlang | rust |
|---|---|---|---|
| `~inc!` at `:~Cap:1:~inc!` | `#<:~Cap:1>`, `:~Cap` (`:*` before) | `:~Cap` | `:~Cap` (`*` before) |
| `~inc!` at `:~A:~inc!` | `*` | `*` | `*` |
| `count` after | 1 | 1 | 1 |
| rooted_requests, four targets | 16 passed | | |
| js project | 5140 passed | | |

## Sent back from review (2027-01-02)

Both earlier send-backs are met on js, erlang and rust, but a singleton's lambda, which the Expect admits ("admitted to a lambda's address"), is still unhandled on erlang:
```brevity
A = actor {
  @lam = { return (x Integer) : Integer -> x * 2 }
}
@alam = { return A.lam() }
```
```
→ { id: '1', op: 'alam', fr: 't' }
← every target: { id: '1', re: '#<:~A:lam:@0>', ty: ['%f', { args: ['Integer'], re: ['Integer'] }], to: 't' }
→ { id: '2', op: { '@0': 10 }, ty: 'Integer', to: ':~A:lam:@0', fr: 't' }
← branch, js and rust: { id: '2', re: 20, ty: 'Integer', fr: ':~A:lam:@0', to: 't' }
← branch, erlang:      { id: '2', ex: { '@0': 'unhandled' }, to: 't' }
   main: unhandled on all three
```
The self-reply tag and the admission rule are still chosen on each runtime's rooted route (rust's `bv_addr_class` or `*`; js re-rooting through `#_localTy`), which the second send-back's point 2 asked to have in one place.

Before readying again:
1. Erlang answers a singleton's lambda at its address.
2. The admission rule and the self-reply tag decided once, in the front end, and read by each runtime.
3. A test of the program above in `rooted_requests.test.js`, on every target.

## Note from `fix-a-lambda-that-writes-nothing-given-to-another-file-s-writing-param-errors` (accepted 2027-01-02)

That ticket lets a lambda that writes nothing fill another file's writing param; the instance case
it names waits on this one. With `s.bv`: `@w! = (f () => (Integer)) -> { return f() }`,
`@f = (f () -> (Integer)) -> { return f() }`, and `m.bv`:
```brevity
use S = "/model/s"
@Box = () -> *{
  @run! = () : Integer -> S.w!(() -> 7)
  @read = () : Integer -> S.f(() -> 5)
}
@inst! = () : Integer -> @Box().run!()
@instRead = () : Integer -> @Box().read()
```
js: `ex: error` for both, main and that branch. erlang: `instRead` times out on both; `inst!`
errors on main and times out on that branch. Expect `inst!` to reply 7 and `instRead` 5, on every
target, with a test.
