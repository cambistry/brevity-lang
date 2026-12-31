---
created: 2026-12-19
commit: https://github.com/cambistry/brevity-lang/compare/main...t/an-actor-literal-after-an-arrow-in-a-local-function-an-arg-a-return-or-an-if-doesn-t-parse
blocked: design
---
# An actor literal should parse after an arrow in a local function, an arg, a return or an if

Follow-up of `a-constructor-is-a-function-returning-an-actor` (accepted 2026-12-19,
`notes/a-constructor-is-a-function-returning-an-actor-2026-12-19.md`: "anything that returns a new
actor is one"). That branch parses `(params) -> *{ … }` where a constructor is bound by name (`C =`,
`@C =`, `C <<`, `new =`, a `^` layer, a file's header) and a block body ending in the literal.

Today: elsewhere it's a parse error, on `main` and that branch alike:

```brevity
@go = (k Integer) -> {
  mk = (n Integer) -> *{ @get = { n + k } }        \ "Unexpected token in expression: STAR"
  return mk(1).get() + mk(2).get()
}
use0 = (m (Integer) -> *{ get () -> (Integer) }) -> m(4).get()
@go2 = { use0((n Integer) -> *{ @get = { n } }) }  \ a lambda arg
F = (n Integer) -> {
  start = n * 2
  return *{ @get = { start } }                     \ a block body returning one
}
G = (b Boolean) -> { if (b) *{ @get = { 1 } } else *{ @get = { 2 } } }
```

A local constructor in a class's function fails the same.

## Expect

- Each shape above parses and builds a new actor per evaluation, reading the call's params and
  locals (`go` replies `5`; `go2` `4`; `F(5).get()` `10`; `G(true).get()` `1`), a runtime test on
  every target.
- Decide (the user, asked before building): whether an actor literal is a value anywhere an
  expression stands (`a = *{ … }` in a body, a new actor each time it's evaluated), and so what a
  local one is (a class, with its family checks, or an unnamed actor).

## Sent back from review (2026-12-22)

Branch `t/an-actor-literal-after-an-arrow-in-a-local-function-an-arg-a-return-or-an-if-doesn-t-parse`
(`8a0694043`) stays on origin. The parse and value work holds for `go`, `F`, `G`, `fresh!`,
`bound`, `nested` and a class's local constructor, and `*{ … }.get()` works (untested).

**Found wrong on the branch.** Compiled on js, erlang and rust, branch beside `origin/main`; run on
js and erlang:

| Shape | `main` | Branch |
|---|---|---|
| The ticket's `go2`: `use0 = (m (Integer) -> *{ get () -> (Integer) }) -> m(4).get()`, `@go2 = { use0((n Integer) -> *{ @get = { n } }) }` | parse error | compiles; **hangs**: sends `{ op: { $new: 4 }, to: '~_lambda_0' }` out to the host, no reply (js and erlang) |
| `G = (b Boolean) -> { if (b) *{ @get = { 1 }; @only = { 5 } } else *{ @get = { 2 } } }`, `@u = { G(false).only() }` | parse error | compiles untyped; `ex: { onlyF: 'error' }` at run time. Typed (`x Integer = G(true).only()`): internal `No type for this DotCallExpr` |
| `v List[Integer] = List.map([1, 2]) (x) -> { *{ @get = { x } }.get() }` | parse error | internal `No type for this Identifier` |
| `Mk = (n Integer) -> *{ @get = { n } }` in a body, then `k Mk = Mk(1)` | parse error | `'Mk' is not a type` (file-level `Mk` works) |

The test swapped the ticket's `go2` (a constructor as an arg) for a literal passed as `Actor`, so
the named case is untested.

**Before readying again:**

1. Make the ticket's `go2` work (`4` on every target) and test that shape, not a substitute.
2. The note `notes/an-actor-literal-is-a-value-anywhere-2026-12-22.md` opens "Decided (the
   user)", but this ticket records no decision. Mark decisions 2 ("never a class: nothing can
   call it") and 3 (`k mk` family checks) provisional, pending `class-as-a-tuple`
   (`notes/an-actor-is-an-addressed-tuple-2026-12-21.md`: positional `$` clauses make an actor
   callable; identity comes from the address), and drop the claim that `k mk` holds: it isn't
   built.
3. Get the user's confirmation of decisions 1 and 4 into this ticket.

**Notes, for the typing pass rather than this branch:** the union member and the trailing-block
literal are the typer not typing a node in the new path, the family of the "has no type" tickets.
A member only some of a union's paths define should be a compile error, typed or untyped; the
literal in a trailing block should type or be refused. Fix here only if a typing pass hasn't
reached them.

## Blocked

Waiting on step 3 of the send-back: the user's confirmation, in this ticket, of the note's
(`notes/an-actor-literal-is-a-value-anywhere-2026-12-22.md`, on this ticket's branch) decisions:

1. An actor literal is a value anywhere an expression stands, a new actor each evaluation,
   closing over the call's params and locals; only a file-level `S = *{ … }` is a singleton.
4. A body's cell the literal reads is read live, as a lambda's is (`F(5).get()` is 99 after
   `c <- 99`).

My lean: confirm both. 1 is the one meaning of `*{` that `a-constructor-is-a-function-returning-an-actor-2026-12-19.md`
("anything that returns a new actor is one") already implies; 4 is how a lambda reads a body's
cell. Decisions 2 and 3 get marked provisional, pending `class-as-a-tuple`, as step 2 says. The
two later children of `an-actor-literal-is-a-value-anywhere` follow 3 and 4, so they wait too.
