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
