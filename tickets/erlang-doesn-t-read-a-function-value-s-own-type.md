---
created: 2026-12-29
blocked: design
---
# Fix: erlang doesn't read a function value's own type

Problem: each function value goes out as Text, its address escaped. js is right.

```brevity
g5 = () -> 5
one = (n Integer) -> n
both = (x Anything) -> { return x, k: x }
held *(() -> (Anything)) = &g5
@typed = { k () -> (Anything) = &g5; return k }
@cell = { return held }
@forwarded = {
  l = (b Anything) -> { return ...both(b) }
  return ...l(&one)
}
```

Problem: a class's lambda held as `Anything` fails its `as`: an error on erlang, `5` on js and rust.

```brevity
take = (v Anything) -> v
C = () -> *{
  @x = {
    g = take((k Integer) -> k + 1)
    h = g as (Integer) -> (Integer)
    return h(4)
  }
}
@x = { c = C(); return c.x() }
```

## Expect

1. **The tag is read as the program runs from its table of function values** (`ast.arms`, each row's `ty`, and
   each declared function's `valueTy`), by the value's address, a rooted instance's by its class's row. The
   tree's tag is `{ kind: 'fn', tag, members }` (src/slot_tags.js): js reads the value's own; erlang
   holds the value as its address and reads `members` off it. `@typed` and `@cell` reply `ty: ['%f', { re: ['Integer'], writes: false }]`, `@forwarded` each slot `one`'s signature.
2. **`@x` replies `5`,** capturing a param and through the class's own function too. The class sends its lambda
   at its own path (`:x:@0`); compare how a file's lambda's `$as` is answered (`bv_fn_op_`,
   `bv_rooted_send_`).

Tests: a runtime test of each on every target, beside `__tests__/cam/instance_function_values.test.js`.

## Merged from

- `erlang-and-rust-read-a-function-value-s-own-tag`
- `a-function-value-in-a-slot-declared-wider-goes-out-untagged`
- `erlang-and-rust-a-function-value-forwarded-through-a-lambda-s-anything-slots-is-text`
- `erlang-a-class-s-lambda-held-as-anything-fails-its-as`

Each holds its own history, probes and send-backs. What is listed above was rechecked on `main`
(6e6837d42, 2026-12-29), but where it says otherwise.

## Done

On `t/a-dynamic-value-is-read-by-what-it-is`, this child's commit, on `main` 45ea535e2. Rust's port
of the first child's test is the next child.

1. **Erlang reads a function value's tag from the program's table.** Each module has
   `bv_fn_value_ty_(Class, At)`, from the front end's rows and each private function's `valueTy`
   (src/codegen/send_scopes.js `fnValueTyRows`, the rows' `[class, address, ty]` beside
   `lambdaArmRows`). `bv_fn_own_ty_` reads it by address: a held value's own tag, the file's
   `#<:~g>` and `#<:h:@0>`, or a rooted instance's `#<:~Box:1:mk:@0>` by its class's row. A `fn` slot reads it,
   falling back as before; `bv_ty_of` reads a `#<:…>` address by it first, so a value passed through
   Anything slots (`@forwarded`) keeps its tag. A List written out holds its elements as the tree says
   (`elementsHeld`), as erlang holds an arg.
2. **A row's type is its value's** (src/slot_tags.js): a hidden overload's row took its clauses' form
   before their types were known, `Anything` for each clause's args. It is now its declaration's
   `valueTy`.
3. **`@x` replies `5`.** A function value's address isn't an actor's (`bv_holds_actor_`), so its `as`
   checks it rather than asking it; and a class's `self_send` takes a held value (`{bv_dyn, …}`) as
   its address, as the file's does.

Tests: `__tests__/cam/function_value_own_tag.test.js`, "a function value held as Anything": `@typed`,
`@cell`, `@forwarded`, and the class's lambda (`@x`, `@y` capturing a param, `@z` through the class's
own function), every target; `front`: `addresses/fn_arms.front.test.js`, a hidden overload's row.

### Probed

On `main` 45ea535e2, as the ticket records them (rechecked on 6e6837d42) → with this child, by the test:

| | erlang before | after |
|---|---|---|
| `@typed`, `@cell` | Text, the address escaped | `%f`, its own |
| `@forwarded` | Text, each slot | `one`'s `%f`, each slot |
| `@x` | error | `5` |
| first child's `union`, `args`, `inList` | the declared tag; `inList`'s Text | its own |

## Sent back from review (2026-12-30)

Reviewed at 7431fdc75. Right: inner-actor, instance and nested function values held as Anything
(wrong or `re: []` on `main`), `as` of a lambda bound first at file level and in a class, a Map
element. One regression:

```brevity
@retList = (n Integer) -> [(x Integer) -> x * 2, n]
```

| erlang | `ty` |
|---|---|
| `main` | `['%t','List',[['%f',{args:['Integer'],re:['Integer']}],'Integer']]` |
| this child and the branch's tip | `['%t','List',[['%or',['%f',…],'Integer'],'Integer']]` |

The element is now `{bv_dyn, …}`, and the list's member reader falls back to the declared element
type, a bare union. A declared `List[Integer | (Integer) -> (Integer)]` is right. (js has `writes:
false` in the element's tag; erlang on `main` and rust leave it out.)

Structure: the address-to-row lookup is decided at run time in each target (erlang a regex
`^~([^:]+):[0-9]+(:.+)$` and a lowercased class; rust `splitn` and `bv_class_key`), and they
disagree (erlang reads `#<:~A:~h>` and `#<:~Outer:~OB:1:~f>`, rust doesn't); the rows are built in
a shared codegen module, not the front end.

1. `retList`'s element tag right on erlang, with a runtime test on every target.
2. Open, the user's: lower the address-to-row lookup into the front end here, or file it. Asked
   before the work resumes.

## Blocked

**Question (yours, from the review's point 2, asked before the work resumes):** the lookup from a
function value's address to its row (its class and its path in the arms table) is decided at run
time in each target, erlang by a regex and a lowercased class, rust by `splitn` and
`bv_class_key`, and they disagree (erlang reads `#<:~A:~h>` and `#<:~Outer:~OB:1:~f>`, rust
doesn't). Lower it into the front end in this child, or file it and go on?

- **A. Lower it here.** The front end gives each row the address forms it answers (its class key
  and path, an instance's `:~C:N` prefix stripped as a rule), and each target matches the value's
  address against those, no parsing of its own. Fixes the disagreement in this child; widens it
  beyond erlang's read.
- **B. File it** (a `Fix:` in Exterminate, naming both runtimes' parsers and the two addresses rust
  misses), and finish this child on its point 1 alone.

Leaning B: point 1 is a narrow erlang fix, and the lowering touches rust's and erlang's runtimes
alike, the shape of its own ticket.

**Done so far:** nothing on this child since the review. Point 1's cause is the review's: the
element is `{bv_dyn, …}`, and the List's member reader falls back to the declared element type, a
bare union (`@retList = (n Integer) -> [(x Integer) -> x * 2, n]`).

**Next:** on either, point 1: a `{bv_dyn, F, Ty}` element read by its `Ty` in the List's tag, with
`retList` in a runtime test on every target; on A, the lowering first.
