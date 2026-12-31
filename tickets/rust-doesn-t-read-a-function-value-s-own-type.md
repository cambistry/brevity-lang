---
created: 2026-12-29
blocked: design
---
# Fix: rust doesn't read a function value's own type

Problem: js is right for each.

```brevity
g5 = () -> 5
one = (n Integer) -> n
both = (x Anything) -> { return x, k: x }
held *(() -> (Anything)) = &g5
C = () -> *{ @pass = (f () -> (Anything)) -> { return f } }
c = C()
@inClass = { return c.pass(&g5) }
@typed = { k () -> (Anything) = &g5; return k }
@cell = { return held }
@forwarded = {
  l = (b Anything) -> { return ...both(b) }
  return ...l(&one)
}
```

| | rust |
|---|---|
| `typed`, `forwarded` | the address escaped, `Text` |
| `cell` | `re: [], ty: ['%t', 'List']` |
| `inClass` | the address, `ty: 'null'` |

## Expect

1. **The tag is read as the program runs from its table of function values** (`ast.arms`, each row's `ty`, and
   each declared function's `valueTy`), by the value's address, a rooted instance's by its class's row. The
   tree's tag is `{ kind: 'fn', tag, members }` (src/slot_tags.js): js reads the value's own; rust
   holds the value as its address and reads `members` off it.

Each replies `ty: ['%f', { re: ['Integer'], writes: false }]`, `forwarded` each slot `one`'s signature.

Tests: a runtime test of each on every target, beside `__tests__/cam/instance_function_values.test.js`.

## Merged from

- `erlang-and-rust-read-a-function-value-s-own-tag`
- `a-function-value-in-a-slot-declared-wider-goes-out-untagged`
- `erlang-and-rust-a-function-value-forwarded-through-a-lambda-s-anything-slots-is-text`

Each holds its own history, probes and send-backs. What is listed above was rechecked on `main`
(6e6837d42, 2026-12-29), but where it says otherwise.

## Done

On `t/a-dynamic-value-is-read-by-what-it-is`, this child's commit, after erlang's.

1. **Rust reads a function value's tag from the program's table,** as erlang does: a generated
   `bv_fn_value_ty(class, at)` from the same rows (src/codegen/send_scopes.js `fnValueTyRows`), and
   `bv_fn_own_ty`: a held `Value::Fn`'s tag, else the address's row, a rooted instance's by its
   class's. A `fn` slot and `bv_ty_of` read it.
2. **`(T)` is `T`** (src/wire_types.js `encodeType`): a type of one positional field alone was a
   one-slot shape, so `held *(() -> (Anything))` was held as a tuple. Rust stored it split (`cell`
   replied `[]`), and `b *(Integer) = 1` didn't build on rust; `...b` failed on js and erlang.
   notes/wire-one-slot-tuple-2026-12-09.md.
3. **A function's value is typed by its reply as the typer finds it** (src/typing.js): `&f` took
   `f`'s type before `f`'s reply was known, so `@hand = { return &f }` replied
   `['%f', { re: [], … }]` for `f = { 8 }`. The typer settles the clauses first.
4. **The table's rows are each value's type** (src/slot_tags.js): a named lambda's row has its
   `writes` by its name, and a lambda written as a reply declared a function type has that type
   (`placedTy`, until `fix-a-function-type-s-input-and-a-function-s-param-of-one-spelling-differ`).
5. **`inClass`:** rust inlines a class's handler given a function arg; a bind that keeps the reply
   whole now holds the inlined value as the call does, a Tuple of it.

Tests: `__tests__/cam/function_value_own_tag.test.js` (`inClass` added), every target;
`__tests__/cam/rooted_addresses.test.js`'s function values reply `re: ['Integer']`, what each calls
to; `front`: `types/wire_type_encoding.front.test.js` (`(Text)` is `Text`),
`addresses/fn_arms.front.test.js` (a named lambda's row `->`).

### Probed

| | rust on `main` (6e6837d42) | with this child |
|---|---|---|
| `typed`, `forwarded` | the address escaped, `Text` | `%f`, its own |
| `cell` | `re: [], ty: ['%t', 'List']` | `#<:~g5>`, `%f` |
| `inClass` | `ty: 'null'` | `%f` |
| `boxF` (`f = { 8 }`), each target | `re: []` | `re: ['Integer']` |

## Sent back from review (2026-12-30)

Reviewed at 858e78733. Right on every target: `typed`, `cell`, `forwarded`, `inClass` (bound and
called through), `&eight` returned as the tail and named, an instance's values. Two gaps where
erlang, the sibling port, is right:

```brevity
@capList = (n Integer) -> {
  xs List[Anything] = [(x Integer) -> x * n, n]
  return xs
}
Outer = actor { @give = { return &h }; h = { 5 } }
idA = (a Anything) -> a
@inner = { return idA(Outer.give()) }
```

| Shape | js | erlang | rust branch | rust `main` |
|---|---|---|---|---|
| `capList` (file or class) | own `%f` | own `%f` | Text, escaped | Text, escaped |
| `inner` (an inner actor's function value) | Text | own | Text, escaped | Text |

Rust doesn't read `elementsHeld`; a closure's address carries its construction id
(`:capList:@0:1`), which no row has. `bv_fn_own_ty` reads only `~Class:N:…` addresses.
Structure: a row's `writes` comes from a name regex (`/[!.]$/`, slot_tags.js), a second copy of the
typer's naming rule (`fnType`, src/typing.js); rust's address parser is a second copy of erlang's.

1. Rust holds a List literal's elements by `elementsHeld`, as erlang does, with a test of a
   capturing lambda in a List of Anything.
2. Rust reads an inner actor's function addresses, as erlang does.
3. A test of `...b` of `b *(Integer)`.
4. Open, the user's: `(T)` is `T` (src/wire_types.js) also compiles forms `main` refuses
   (`x (Integer) = 4`, `p (Integer)`, `List[(Integer)]`, `(a (Integer | Text))`). It follows
   notes/wire-one-slot-tuple-2026-12-09.md (`(5)` is `5`), but no ticket asked it of source types.
   Asked before the work resumes.

## Blocked (2026-12-31)

The send-back's item 4 is asked before the work resumes: `(T)` reads as `T` (src/wire_types.js) in source
types too, so `x (Integer) = 4`, `p (Integer)`, `List[(Integer)]` and `(a (Integer | Text))` compile, which
`main` refuses. notes/wire-one-slot-tuple-2026-12-09.md settles it for wire values (`(5)` is `5`); no ticket
asked it of a type written in source.

- **A. A one-slot tuple type is its slot, in source as on the wire.** The four forms compile, each as its
  `T`. One rule for values and types alike, as the note has it for values.
- **B. Refused in source.** `(T)` written as a type is a parse or type error, as on `main`; the reduction
  stays where the wire produces it (a reply's `ty`, `*(Integer)`'s spread). The branch keeps it out of
  source types.
- **C. A note first.** Undecided, the branch refuses as B, and a design ticket asks for the note.

Lean: B. A one-slot type in source has no use a plain `T` hasn't, and a written `(Integer)` is likelier a
slip than a choice; the wire rule is about values that arrive, not types a person writes.

Items 1–3 (rust reading `elementsHeld`, an inner actor's function addresses, and a test of `...b` of
`b *(Integer)`) don't wait on it, but the branch's change to `(T)` is under them, so the work resumes once
this is settled.
