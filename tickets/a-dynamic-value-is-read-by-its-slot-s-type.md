---
created: 2026-12-29
---
# Fix: a dynamic value is read by its slot's type, not its own

Problem: a function value goes out as Text, or by its slot's signature, on every target.

```brevity
g5 = () -> 5
any1 = (x Anything) -> 1
idU = (f () -> (Integer | Text)) -> f
narrow = (f (Integer) -> (Integer)) -> f
@inList = (n Integer) -> { xs List[Anything] = [(x Integer) -> x * 2, n]; return xs }
@union = { return idU(&g5) }
@args = { return narrow(&any1) }
```

| | `ty` today | expect |
|---|---|---|
| `inList(3)` | `['%t', 'List', ['Text', 'Integer']]`, the address escaped | the lambda's own `%f`, its address |
| `union` | `re: [['%or', 'Integer', 'Text']]` | `re: ['Integer']` |
| `args` | `args: ['Integer']` | `args: ['Anything']` |

Problem: a `List[Anything]`, which holds no null, takes one.

```brevity
@door = (xs List[Anything]) -> List.size(xs)                                   \ [1, null]: js, rust 2; erlang refuses it, right
@as = (xs List) -> { ys List[Anything] = xs as List[Anything]; return List.size(ys) }   \ 2 on every target
```

Problem: equality of a dynamic value and a number throws.

| Given | js | erlang | rust, right |
|---|---|---|---|
| `(a Anything) -> a == 2.5`, a Text | error | error | `false` |
| `(a Anything) -> a != 2.5`, a Text | error | error | `true` |
| `(a Integer \| Text) -> a == 2`, a Text | error | `false` | `false` |
| `(a Integer?) -> a == 2`, `null` | error | `false` | `false` |

From `a-forwarded-reply-of-a-union-is-tagged-by-its-value`:

From `a-forwarded-reply-carries-the-ty-it-came-with`.

Problem: a reply that forwards a call's reply whole is tagged statically with the called function's
one known shape (`src/call_types.js` markForwardedReplies). When the function returns different
types on different paths, there's no one shape, and the forward goes out untagged:

```brevity
C = *{
  @m = (b Boolean) {
    if b { return "x" }
    return 9
  }
}
@inClass = (b Boolean) {
  c = C()
  return c.m(b)          // today: re: ['x'] or [9], no ty; expect its ty
}
```

`__tests__/functions/return_shapes.test.js` ("in a class", twice) records it as it is today.

From `an-untyped-bind-of-anything-is-tagged-only-on-rust`:

Found on `a-bind-of-a-value-nothing-types-is-a-compile-error`.

Problem: a reply of a name written `Anything` is tagged by what it holds, on every target. One bound
with no type to a value of anything is tagged on rust alone:

```brevity
plain = Text.split("a b", " ")
@typed = (i Integer) -> {
  r Anything = if (i >= 0) List.at(plain, i) ?? "?" else "?"
  return :r                \ ty: [{ r: 'Text' }] on js, erlang, rust: right
}
@untyped = (i Integer) -> {
  r = if (i >= 0) List.at(plain, i) ?? "?" else "?"
  return :r                \ ty: [{ r: 'Text' }] on rust: right; none on js, erlang: wrong
}
```

From `a-pattern-that-may-be-a-text-or-a-regex-fails-as-it-runs`:

Found working `a-wrong-type-given-to-a-service-a-builtin-or-a-field-compiles` (2026-12-29), whose
Expect has a pattern slot take a Text and a Regex both, so this compiles.

Problem: as it runs, js replies `ex: { pattern: 'error' }`; rust doesn't build (`regex::Regex: IntoValue`
not satisfied, `Value` cannot be dereferenced); erlang and browser fail too. `main` the same.

```brevity
@pattern = (t Text, c Boolean) -> Text.contains(t, if (c) "a" else /b+/)
```

Each codegen chooses a pattern's form by its node as it generates the call
(`expr.args[1].type === 'RegexLiteral'`, src/codegen/javascript/method_tables.js and its rust and
erlang peers), so a pattern whose form is known only as it runs has no path: a per-target copy of one
decision (notes/codegen-decides-nothing-2026-12-22.md).

## Expect

Each is decided once, in the front end (notes/codegen-decides-nothing-2026-12-22.md), and read off the tree.

1. **A function value is tagged by its own type,** args as well as reply, in a List's element too
   (src/slot_tags.js).
2. **A `List[Anything]` refuses a null element** at a param and by `as`; a bare `List` (`List[Anything?]`)
   takes it. The param's type and the `as` descriptor say so (`asDescriptor` gives `l: null` for
   `ofAnything`), no matcher by itself.
3. **An `==` with a dynamic operand compares by value,** values of different kinds being unequal. The node
   says which comparison it is (js's `_bv_num_op` and erlang's float compare choose by their operands).

What erlang and rust need to read a function value's own type is theirs:
`erlang-doesn-t-read-a-function-value-s-own-type`, `rust-doesn-t-read-a-function-value-s-own-type`.

- **From `a-forwarded-reply-of-a-union-is-tagged-by-its-value`:** the forwarded reply says the tag the reply came with, on js, erlang and rust. That needs the
  tags carried with the reply through the bind at runtime: js can keep them on the Object
  (`positional_types`, `named_types`); erlang's Object is `{Pos, Named}` and its in-process replies
  carry values only (`{bv_reply, Id, Re}`), and rust's `await_response` likewise.

- **From `an-untyped-bind-of-anything-is-tagged-only-on-rust`:** tagged on every target. A bind kept untyped because its value is anything is an `Anything`
  (notes/untyped-binds-take-their-value-s-type-2026-12-02.md), so it should go out as `r Anything`
  does.

- **From `a-pattern-that-may-be-a-text-or-a-regex-fails-as-it-runs`:** the front end decides a pattern's form (a Text, a Regex, or either as it runs) and the lowered
  tree says it; each target runs the either case. This runtime test, on every target:
  
  ```js
  describe("a builtin's pattern, a Text or a Regex", () => {
    const script = `
      @pattern = (t Text, c Boolean) -> Text.contains(t, if (c) "a" else /b+/)
    `;
  
    it('either, as it runs', async () => {
      await expectBehavior(script,
        { input: { id: '2', op: { pattern: ['xbbx', false] }, ty: ['Text', 'Boolean'], fr: 'c' } },
        { output: { id: '2', re: true, ty: 'Boolean', to: 'c' } },
        { input: { id: '3', op: { pattern: ['xbbx', true] }, ty: ['Text', 'Boolean'], fr: 'c' } },
        { output: { id: '3', re: false, ty: 'Boolean', to: 'c' } },
      );
    });
  });
  ```

Tests: a runtime test of each on every target, 1's beside `__tests__/cam/instance_function_values.test.js`;
a `front` test of 2's descriptor and 3's node.

## Merged from

- `a-function-in-a-list-of-anything-goes-out-tagged-as-text`
- `a-function-value-in-a-slot-declared-wider-goes-out-untagged`
- `a-list-of-anything-holds-no-null-element-at-the-door-and-through-as`
- `equality-of-a-dynamic-value-and-a-number-throws-on-js-and-erlang`
- `a-forwarded-reply-of-a-union-is-tagged-by-its-value`
- `an-untyped-bind-of-anything-is-tagged-only-on-rust`
- `a-pattern-that-may-be-a-text-or-a-regex-fails-as-it-runs`

Each holds its own history, probes and send-backs. What is listed above was rechecked on `main`
(6e6837d42, 2026-12-29), but where it says otherwise.

## Done

On `t/a-dynamic-value-is-read-by-what-it-is`, this child's commit, on `main` 45ea535e2. Breaks erlang
and rust in one test, `function_value_own_tag`; their ports are the next two children.

1. **A function value is tagged by its own type** (src/slot_tags.js). A slot of a function type may
   hold a function of a narrower type (a reply narrower than a union, args wider), so every function
   slot is `fn`: the value's own tag, which js reads (`_bvFn`'s). `members` come only where the
   declared type admits Anything; elsewhere null, and erlang and rust send the declared tag, as before.
   A List written out whose element is Anything or a union holds each element as an arg to such a
   param is (`ListLiteral.elementsHeld`); js writes a held lambda with its tag, as for an arg.
2. **A `List[Anything]` refuses a null element.** Its `as` descriptor is `{ l: 'Anything' }`, any value
   but null, which every target's matcher has; a bare `List` keeps `{ l: null }` (src/as_check.js).
   At a param, js and rust left a List of Anything out of their type match (js `List[Anything]`, rust
   any List of Anything): both now match it, as erlang did, so `[1, null]` is `unhandled` everywhere.
3. **An `==` with a dynamic operand compares by value** (`BinaryExpr.byValue`, src/slot_tags.js): two
   numbers as numbers, values of different kinds unequal. js `_bv_num_op`, erlang
   `bv_eq_by_value_`, rust `bv_eq`, each where the node says. Rust compared `Integer | Text` with `2` by
   converting the value to an Integer.
- **From `a-forwarded-reply-of-a-union-is-tagged-by-its-value`:** already right on `main` 45ea535e2 on
  every target (`return_shapes.test.js` "in a class", twice; its stale comment corrected).
- **From `an-untyped-bind-of-anything-is-tagged-only-on-rust`:** already right on `main` 45ea535e2 on
  every target; a test added.
- **From `a-pattern-that-may-be-a-text-or-a-regex-fails-as-it-runs`:** split into
  `fix-a-pattern-that-may-be-a-text-or-a-regex-fails-as-it-runs`, parked on whether a regex is a
  value (rust has no `Value` for one, and `Regex` isn't a type a program writes).

Tests: `__tests__/cam/function_value_own_tag.test.js`, `core_types/list_of_anything_null.test.js`,
`operators/equality_of_a_dynamic_value.test.js`, `values/untyped_bind_of_anything.test.js`, each on
every target; `front`: `values/slot_tags.front.test.js` (elements held), `operators/equality.front.test.js`
(by value), `types/held_actor_as.front.test.js` (a List's descriptor).

### Probed

On `main` 45ea535e2 → with this child (js, erlang, rust):

| | before | after |
|---|---|---|
| `union`, `args` | the declared tag, all three | own tag on js; declared on erlang, rust (their children) |
| `inList(3)` | address escaped, `Text`, all three | own `%f` on js; erlang, rust as before |
| `door([1, null])` | js, rust `2`; erlang `unhandled` | `unhandled`, all three |
| `as` of `[1, null]` | `2`, all three | refused, all three |
| `a == 2.5`, `a` a Text | js, erlang error; rust `false` | `false`, all three |
| `unionEq("2")` | not probed before | `false`, all three |
| `untyped` | `{ r: 'Text' }`, all three | the same |

## Sent back from review (2026-12-30)

Reviewed at 60d704440. The ticket's own shapes are right (`union`, `args`, `door`, the `==` cases,
`==` in a lambda and a class); its first item misses its own place, and the targets disagree on a
lambda's tag. Each row is the same on `main`.

```brevity
idU = (f () -> (Integer | Text)) -> f
narrow = (f (Integer) -> (Anything)) -> f
@all = (n Integer) -> {
  xs List[Anything] = [(x Integer) -> x * n]
  return xs
}
@own = { l = () -> 7; return idU(&l) }
@nar = { return narrow((x Anything) -> 2) }
```

| Shape | js | erlang | rust |
|---|---|---|---|
| `all`: a List of Anything, every element a function | Text, escaped | Text, escaped | Text, escaped |
| `own` | the slot's `re: ['%or', …]` | own `['Integer']` | own |
| `nar` | the slot's `args: ['Integer']` | own `['Anything']` | own |

`elementsHeld` is decided by the literal's own inferred type (`List[fn]`), not the slot it fills,
so it's null when no element is a plain value. In `own` and `nar` one value's tag is decided twice:
js by the arg's `heldAs` (the slot's), erlang and rust by the arms row (the lambda's own).

1. A List literal's elements held by the slot it fills (`all`, and a lambda alone in a List of
   Anything), with a runtime test on every target.
2. A lambda's tag decided once, in the front end, its own: js agrees with erlang and rust on `own`
   and `nar`.

Filed from this review (Exterminate): `fix-a-function-value-from-another-actor-or-the-wire-held-as-anything-goes-out-as-text-on-js`,
`fix-a-function-value-in-a-map-of-anything-goes-out-as-text-on-js`,
`fix-equal-lists-held-as-anything-compare-unequal-on-js`, `fix-less-than-of-a-union-of-numbers-errors-on-js`.

Open, the user's: a function value given to a `Function` slot (`pass = (f Function) -> f`,
`pass(&k)`) goes out `ty: 'Function'` on every target, as `tagOf` holds a `Function` slot static.
Whether it should carry its own type is undecided; not filed.

## Done again (2026-12-30)

A fixup of this child's commit on `t/a-dynamic-value-is-read-by-what-it-is` (aced0b1be).

1. **A List literal's elements are held by the slot it fills.** `elementsHeld` (src/slot_tags.js)
   reads the slot's type where it's declared, a typed bind's (`xs List[Anything] = …`) or a param's
   of the function called, before the literal's own: a List of nothing but function values held as
   Anything holds each as what it is. Rust's List literal reads `elementsHeld` (`rustHeldArg`), as
   erlang's and js's do; it read none, so even with the slot's tag its lambda went out as Text.
2. **A lambda's tag is its own on js too, from the one table.** Erlang and rust read a function
   value's own type by its address from the front end's arms rows (`fnValueTyRows`); js read only a
   wrapped function's (`_bvFn`), so a lambda passed as its address alone took the slot's declared
   tag. Each js class holds the same rows for its class (`_bvFnTys`), and a `fn` slot reads a bare
   address there (`jsTag`). The front end's `argHeld` is unchanged: holding at a function-typed
   param too was tried and broke erlang, whose function params take an address, not a `bv_dyn`.
3. Tests: `all`, `given` (a List literal given to a param of `List[Anything]`), `own`, `nar` in
   `function_value_own_tag.test.js`, every target; `front`: the slot's element, a bind's and a
   param's (`values/slot_tags`).

The open question the review left (a `Function` slot's value tagged `'Function'`) is untouched.

### Probed

| Shape | js | erlang | rust | browser |
|---|---|---|---|---|
| `all(3)` | `re: '#<:all:@0:1>'`, `ty: ['%t', 'List', ['%f', { args: ['Integer'], re: ['Integer'], writes: false }]]` (was Text) | the same (was Text) | the same (was Text) | the same |
| `given` | `re: '#<:given:@0>'`, the lambda's own | the same | the same | the same |
| `own` | `['%f', { re: ['Integer'] }]` (was the slot's `%or`) | the same | the same | the same |
| `nar` | `['%f', { args: ['Anything'], re: ['Integer'] }]` (was the slot's args) | the same | the same | the same |
| front 6008, js 5111, cam/functions/list/lambda/union tests 15284 off js | pass | pass | pass | pass |

## Sent back from review (2026-12-31)

Reviewed at aced0b1be. Right at file level, and a List of Anything in a class's function and a lambda;
a lambda's tag in a class's function, and a List literal filling a declared reply, are not.

```brevity
idU = (f () -> (Integer | Text)) -> f
K2 = () -> *{
  @own = { l = () -> 7; return idU(&l) }
  @lam = { return idU(() -> 7) }
}
@ownClass = { return K2().own() }
@lamClass = { return K2().lam() }
@ret = (n Integer) : List[Anything] -> [(x Integer) -> x * n]
```

```
→ { id: '2', op: 'ownClass', fr: 'c' }
js, erlang  ← { id: '2', re: '#<:~K2:1:own:l>', ty: ['%f', { re: [['%or', 'Integer', 'Text']], writes: false }], to: 'c' }
rust        ← { id: '2', re: '#<:~K2:1:own:l>', ty: ['%f', { re: ['Integer'], writes: false }], to: 'c' }
→ { id: '3', op: 'lamClass', fr: 'c' }
js, erlang  ← { id: '3', re: '#<:~K2:2:lam:@0>', ty: ['%f', { re: [['%or', 'Integer', 'Text']], writes: false }], to: 'c' }
rust        ← { id: '3', re: '#<:~K2:2:lam:@0>', ty: ['%f', { re: ['Integer'], writes: false }], to: 'c' }
→ { id: '1', op: { ret: 3 }, ty: 'Integer', fr: 'c' }
every target, main too  ← { id: '1', re: '\\#<:ret:@0:1>', ty: ['%t', 'List', 'Text'], to: 'c' }
```

At file level (`@own`, `idU(() -> 7)`) all three reply `re: ['Integer']`.

1. A lambda's own tag in a class's function on js and erlang, `ownClass` and `lamClass` as rust has them.
2. A List literal's elements held by a declared reply's type too (`ret`: the lambda's own `%f`, its
   address unescaped).
3. Both in `function_value_own_tag.test.js`, every target.

## Done again (2026-12-31)

Fixups of this child's commit on `t/a-dynamic-value-is-read-by-what-it-is` (ae55cba29), and of
its erlang and rust siblings' (cf39f5823, 76442f132), where the address parse each fixes came in.

1. **A lambda's tag in a class's function, on js and erlang.**
   - js: each class's `_bvFnTys` held its own class's rows by a bare `#<:own:l>`, but the value is
     the instance's address (`#<:~K2:1:own:l>`) and is read by the file's reply, not K2's. Every
     class holds the program's rows, by class and path, and `_bvFnOwnTy` (preambles) reads an
     address as rust's `bv_fn_own_ty` and erlang's `bv_fn_own_ty_` do.
   - erlang: a forwarded call's reply (`return K2().own()`, lowered to `...asraw`) was tagged from
     `forwardFields` with nothing to read, so a `fn` slot fell to its declared tag. The forward's
     tags read the reply (`genTyBody`, program.js's `'Re'`): one value as itself, several from
     their pair.
2. **A List literal under a declared reply.** The reply's `as` wraps the literal (`AsExpr`), so no
   slot reached it: a List written out under `as T` is held by `T` (`src/slot_tags.js` `slotOf`),
   a declared reply's among them. `ret` is a List of the lambda's own `%f` on every target, its
   address unescaped.
3. **Found probing, fixed:** an instance of a class nested in a class (`#<:~Out:1:~In:1:own:l>`)
   took the declared tag on all three runtimes, each parsing the first class of the address: each
   reads the innermost. A forward of a value and a named one (`return ...K3().two()`) took the
   declared tag on erlang.
4. Tests: `ownClass`, `lamClass`, `ret`, `nested`, `twoFwd` in `function_value_own_tag.test.js`,
   every target; front (`values/slot_tags`): a List held by a declared reply's type and an `as`'s.

Each runtime still parses an address into its class and path itself: js's `_bvFnOwnTy`, erlang's
`bv_fn_own_ty_` and rust's `bv_fn_own_ty`, three copies of one rule; the rows they read are the
front end's (`fnValueTyRows`). The `replyAs` of a member call's function-typed reply is left: it
doesn't change a tag here (tried and dropped).

### Probed

| Shape | js | erlang | rust | browser |
|---|---|---|---|---|
| `ownClass` | `['%f', { re: ['Integer'] }]` (was `%or`) | the same (was `%or`) | the same | the same |
| `lamClass` | the same (was `%or`) | the same (was `%or`) | the same | the same |
| `ret(3)` | `re: '#<:ret:@0:1>'`, a List of the lambda's `%f` (was escaped, Text) | the same (was Text) | the same (was Text) | the same |
| `nested` (`Out` › `In`) | `['%f', { re: ['Integer'] }]` (was `%or`) | the same (was `%or`) | the same (was `%or`) | the same |
| `...K3().two()`, `(l, k: 1)` | `[%f Integer, { k: Integer }]` | the same (was `%or`) | the same | — |
| `...K().pos()` `(l, 2)`, `...K().nm()` `(a: l, k: 1)` | the lambda's own | the same | the same | — |
| `[() -> 7, 3] as List[Integer \| () -> (Integer)]` | the lambda's own, `Integer` | the same | the same | — |
| `function_value_own_tag.test.js` | pass | pass | pass | pass |
| front `values/slot_tags` (33), its new case without the rule | pass; fails | | | |
