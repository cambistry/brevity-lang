---
created: 2026-12-29
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-held-actor-isn-t-asked-for-the-type-wanted
---
# Fix: a held actor isn't asked for the type wanted

Problem: an actor under a type of another kind is asked for it (`$as`), in some places and not in others.

```brevity
One = () -> *{
  as Integer = () -> 1
  as Text = () -> "one"
}
c *Anything = One()
@cell = { w Integer = c; return w + 1 }
@union = { o One | null = One(); w Integer = o; return w }

mkOne = () -> One()
Maker = () -> *{ @make = { return One() } }
ri = (c Boolean) : Text -> if (c) mkOne() else "x"
rm = () : Text -> { k = Maker(); return k.make() }
@viaIf = { return ri(true) }
@viaInstance = { return rm() }

@lambda = {
  f = (v Anything) -> { w Integer = v; return w + 1 }
  return f(One())
}
```

| | js | erlang | rust | expect |
|---|---|---|---|---|
| `cell` | `2` | asks out of the file, `to: null` | doesn't build | `2` |
| `union` | refused at the bind, "No matching 'as' clause in actor 'One' for type 'One \| null'" | the same | the same | `1` |
| `viaIf`, `viaInstance` | error | error | `"one/1"`, the address as Text | `"one"` |
| `lambda` | `2` | asks out of the file, `to: null` | asks out, `to: 'one/1'` | `2` |

A file function's `Anything` param and a class function's are right on every target today.

From `fix-a-bind-narrowing-an-actor-to-its-class-errors-at-run-time`:

Found working `a-reply-held-whole-is-typed-by-what-its-source-says` (2026-12-29), on `main` too (1dcb33de6),
every target.

Problem: a typed bind of a name typed `Actor` to the class of the actor it holds lowers to an `AsExpr`
asking the actor (`ask: 'actor'`, src/as_check.js), and the actor doesn't answer `$as` for its own
class: the handler replies an error.

```brevity
@Box = (n Integer) -> *{
  @get = () -> { return n }
}
@typed = {
  a Actor = @Box(2)
  b @Box = a            \ asked `$as :Box`: `ex: { typed: 'error' }`
  return b.get()
}
@bound = {
  a Actor = @Box(2)
  b = a as @Box         \ the same bind (`as` a class, parsed on t/every-name-and-call-has-its-type)
  return b.get()
}
```

`(a as @Box).get()`, a coercion in place, isn't asked: it sends, and replies.

## Expect

The tree marks every place an actor may stand under a type of another kind (src/as_check.js: `holderOf`,
`asksActor`, which matches only a `FunctionCallExpr`), and each target asks it where it lives.

1. **A union with an actor member, and a cell, are held as an `Anything` local is:** asked when the value is
   an actor as it runs, else checked. An actor bound to a union it's a member of is bound as it is.
2. **A declared reply asks through an `if`'s branches,** and through an instance's or another actor's call.
3. **An instance of the file's is asked in the file,** from a lambda too: never on the wire.

- **From `fix-a-bind-narrowing-an-actor-to-its-class-errors-at-run-time`:** an actor answers `$as` for its own class and each it descends from, replying itself, so both
  reply `2` on every target. Decided once, in the front end (notes/codegen-decides-nothing-2026-12-22.md,
  rule 3): an implicit `as` clause per class, say, not a runtime branch per target.
  
  Tests: a runtime test of both binds, every target; with
  `__tests__/types/a_send_needs_a_shape.test.js` taking the bound form.

Tests: a runtime test of each on every target, 1's in `__tests__/types/held_actor_as.test.js`, 2's beside
`keywords/self_as.test.js`'s `valueTyped` steps.

## Merged from

- `a-name-that-may-hold-an-actor-by-a-union-or-a-cell-is-asked`
- `a-declared-type-over-an-if-or-an-instance-call-replying-an-actor-isn-t-asked`
- `an-anything-param-given-a-private-instance-is-asked-on-the-wire`
- `fix-a-bind-narrowing-an-actor-to-its-class-errors-at-run-time`

Each holds its own history, probes and send-backs. What is listed above was rechecked on `main`
(6e6837d42, 2026-12-29), but where it says otherwise.

## Done

On `t/a-held-actor-is-reached-wherever-it-is-held`, this child's commit.

1. **An actor answers `as` its own class with itself** (src/as_check.js `answerOwnClasses`): for each
   class a bind asks an actor for (`b @Box = a`, `a as @Box`), the front end writes an
   `as C = () -> self` clause on that class and on each class that descends from it, unless one is
   written already. Each target makes it as it makes a written clause. Erlang packs an instance
   replying itself as a self-return is packed (`bv_object_pack` of a pid).
2. **Bound to `Actor`, an actor is bound as it is,** not asked (`holderOf`). An actor bound to a union
   with its own class among the members isn't refused (src/validate.js `checkAsClauseMatch`).
3. **A union with an actor among its members** (`One | Text`) asks `either`: the actor if one stands
   there as it runs, else the value checked.
4. **A declared reply over an `if`, or over an instance's call** (`asksActor`, a `DotCallExpr` and an
   `IfExpr` as well as a `FunctionCallExpr`): bound first, then asked, `actor` where the value is
   wholly one, `either` where it may be one.
5. **An instance of the file's is asked in the file,** wherever it's held: erlang by its pid
   (`is_pid`, a held reply taken as its one value); rust by a handle naming one of the file's classes
   (`one/1`, child_dispatch), and a cell by its state. js was right.

| | js | erlang | rust |
|---|---|---|---|
| `cell` | `2` | `2` | `2` |
| `union` (`One \| Text`, either branch) | `"one"`, `"x"` | the same | the same |
| `viaIf` (`true`, `false`), `viaInstance` | `"one"`, `"x"`, `"one"` | the same | the same |
| `lambda` | `2` | `2` | `2` |
| `typed`, `bound`, bound to `Actor` and back | `2`, `2`, `4` | the same | the same |

**`One | null`:** the bind `w Integer = o`, `o One | null`, is refused as any value that may be null is
("Cannot bind 'w Integer' to a value that may be null (One | null): assert it with 'as One', or give a
default with '??'"). That refusal is the rule for every type, so the case is tested as `One | Text`.

**From child 1:** a set on a name typed `Actor` (`t Actor = s; t <- 9`) is refused ("only 'ref'
variables and actor references support '<-'"), as a call on one is (notes/a-send-needs-a-shape-2026-12-29.md).

Tests: `__tests__/types/held_actor_as.test.js` (cell, union, lambda); `__tests__/keywords/self_as.test.js`
(an `if`'s branches, an instance's call); `__tests__/types/a_send_needs_a_shape.test.js` (bound, typed,
by way of `Actor`); `front`: `types/held_actor_as.front.test.js`, four cases.

## Sent back from review (2026-12-30)

A regression: a union cell holding an actor replies the actor through a `Text` bind. The new union rule in
`holderOf` (src/as_check.js) asks `either` of a local (`Identifier`) only; for a cell (`RefRead`) it returns
`null`, so the cell is neither asked nor checked.

```brevity
One = () -> *{
  as Text = () -> "one"
}
K = () -> *{
  u *One | Text = One()
  @ucell = {
    w Text = u
    return w
  }
}
k = K()
@classCell = { return k.ucell() }
u *One | Text = One()
@fileCell = {
  w Text = u
  return w
}
```

| | `main` (748ed2e87) | branch |
|---|---|---|
| `→ { id: '1', op: 'classCell', fr: 'c' }` | js `← { re: 'one', ty: 'Text' }`; erlang: the `$as` goes out, `to: null`; rust doesn't build | js, erlang `← { re: '#<:~One:1>', ty: ':~One' }`; rust `← { re: 'one/1', ty: 'Text' }` |
| `→ { id: '2', op: 'fileCell', fr: 'c' }` | js `← { re: 'one', ty: 'Text' }`; erlang no reply | js, erlang `← { re: '#<:~One:2>', ty: ':~One' }`; rust `← { re: 'one/2', ty: 'Text' }` |

Expected on every target: `← { re: 'one', ty: 'Text' }`.

A gap left, rust: an `Actor` cell in a body, narrowed to its class.

```brevity
@Base = (n Integer) -> *{
  @get = () -> { return n }
}
@narrowedLocal = {
  a *Actor = @Base(4)
  b @Base = a
  return b.get()
}
```

```
→ { id: '1', op: 'narrowedLocal', fr: 'c' }
js, erlang  ← { id: '1', re: 4, ty: 'Integer', to: 'c' }
rust        ← { id: '1', re: null, ty: 'Integer', to: 'c' }      (main: ex on js and rust; erlang's $as went out)
```

The same narrowing of a file's `a *Actor` replies 4 on rust.

The rust build failure of a lambda in a class's function given an instance as `Anything` is on `main` too:
filed apart, `fix-rust-a-lambda-in-a-class-s-function-given-an-instance-as-anything-doesn-t-build`.

Before readying again (a fixup of this child's commit on `t/a-held-actor-is-reached-wherever-it-is-held`):
1. Ask the union rule of a cell (`RefRead`) as of a local, on every target; `classCell` and `fileCell` reply
   `'one'`.
2. Rust: the body's `Actor` cell narrowed to its class replies 4.
3. Tests: both union cells and the body's `Actor` cell in `types/held_actor_as.test.js`, every target.

## Done again (2026-12-30)

A fixup of this child's commit on `t/a-held-actor-is-reached-wherever-it-is-held` (dc02203d3).

1. **A union cell is asked as a union local is** (`holderOf`, src/as_check.js): `either`, for a
   `RefRead` as for an `Identifier`. `classCell` and `fileCell` reply `'one'` on every target.
2. **Rust:** a body cell typed wider than the class it's given (`a *Actor = @Base(4)`) holds an
   instance, not a flattened child. The front end marks it (`holdsInstance` on the `RefDecl`,
   src/validate.js; contracted in src/tree_contract.js, so the codegen guard holds no new place),
   and rust builds it as an instance. Its read in an ask goes through rust's cell read (the body's
   `refs`, not the file's state); and `either` asks a handle of the file's (`one/1`) as it asks an
   actor by its address (src/codegen/rust/expressions.js `rustAskAs`). `narrowedLocal` replies 4.
3. Tests: `classCell`, `fileCell` and `narrowedLocal` in `__tests__/types/held_actor_as.test.js`,
   every target; `front`: the union cell asks `either`, and `holdsInstance` on an `Actor`-typed
   cell and not on a class-typed one.

### Probed

| Case | js | erlang | rust | browser |
|---|---|---|---|---|
| `classCell` | `'one'` | `'one'` | `'one'` | `'one'` |
| `fileCell` | `'one'` | `'one'` | `'one'` | `'one'` |
| `narrowedLocal` | 4 | 4 | 4 | 4 |
| `held_actor_as` whole (28) | pass | pass | pass | pass |

A cell typed `*@Box` isn't a pointer to the validate pass that lowers pointer writes (its `classOf`
looks a public class up as `Box`, the class being `Box__pub`); left as it was, noted here.
