---
created: 2026-12-23
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-reply-held-whole-is-typed-by-what-its-source-says
---
# Fix: a reply held whole is typed as a run of unknown slots, not by what its source says

From `no-tuple-in-the-typer-codegen-runtimes-or-wire`'s review (2026-12-23), gap 4.

Problem: where the compiler held "a tuple of slots unknown" it wrote `'Tuple'`; that branch writes a
run of slots, `[["%many", "Anything"]]`, in the same places, standing for the same thing. A run
there is `Tuple` renamed.

Expect: such a reply is typed by its source, or refused where nothing types it, as decided below.

## Decisions

2026-12-23, the user:

- **No type information at all: it doesn't compile.** A reply nothing types (no document, no
  declaration, an actor of no type known here) is refused where it's held or read, an ordinary
  compile error asking for its type.
- **A source that says `Anything`: the reply is `Anything`.** One value, typed `Anything`; never a
  tuple, never a run. What arrives at run time is typed as whatever arrives, a subtype of
  `Anything`: each value tagged as it came (`_bvDyn`, `bv_dyn_`, `bv_dyn`).
- The DOM document's `data` arg becomes a `Map`, once there is one: a note on
  `map-type-package`, not this ticket's.

## Expect

- **`src/as_check.js` `wholeTy`:** a reply's `ty` undefined is a compile error (above); `Anything`
  stays `Anything`, not `intern([REST_RUN])`.

  ```brevity
  use S = "S" as { get () -> Anything }   // whatever form a document gives Anything in
  @go = {
    ...t = S.get()       // t Anything: one value, tagged as it came
    return t.k           // a read off an Anything, as for any Anything
  }
  ```

  First, measure its reach: which tests and fixtures hold a reply of no type (a call on an actor
  held through `Anything`, a remote with no document), and name each in the ticket before
  changing it. A test that relies on one is given the type, or becomes a compile-error test.
- **Rust's `precomputeGuardedFnCall`** today writes a bind in codegen with a type it chose (the run;
  `'Tuple'` before). It should take the call's own reply type, or the bind be lowered in the front end
  (notes/codegen-decides-nothing-2026-12-22.md). No decision is the user's here.
- With `an-untyped-rest-param-is-refused` and `data`'s `Map`, `REST_RUN` has no reader left: it
  and whatever of `%many` nothing reads go, whichever lands last.

## Done when

- A reply with no type information held whole or read fails to compile; `front` tests for it.
- A reply typed `Anything` held whole is `Anything`: a `front` test of the bind's type, and a
  runtime test on every target that its value goes back out tagged as it came.
- `precomputeGuardedFnCall` decides no type; the decides-nothing allowlist no longer.
- No run of slots written where no rest stands.
- `npm run test` green; the reply-shape report no row worse.

## Rechecked (2026-12-29, `main` 22b94877c)

`main` still writes the run of unknown slots: `...t = S.get()` of a document's `Anything`, and
`...t = a.get()` on an `Actor`, both bind `t` as `[["%many", "Anything"]]` (`wholeTy`, src/as_check.js),
and rust's `precomputeGuardedFnCall` (src/codegen/rust/expressions.js) still chooses it. A service with
no document is refused already. The decisions stand.

Kept out of group 2's merged tickets: it is a ticket's work by itself, its reach to be measured first.

## Decided (2026-12-29)

The user, settling the question measuring the reach raised: `notes/a-send-needs-a-shape-2026-12-29.md`.
**No message without a shape to send to:** a send is a compile error unless the receiver's type gives its
ops, declared here, from a service doc, or coerced (`(a as @Box).who()`, `x as { fetch () -> "payload" }`).
`Anything` isn't `Actor` (it holds by-value atoms and terms too); neither has a shape, so neither takes a
send, and each still holds, passes and compares. Construction is a send: `k Actor = …; k(8)` is refused,
`(k as @N)(8)` is an `@N`. So every reply is typed by its source's shape, and a reply with no type is
unreachable: its send is refused first. This supersedes the a/b/c question (none of them: the refusal is at
the send, not the reply).

**Measured** (`wholeTy` instrumented, `test:front` and `test:js` on `t/every-name-and-call-has-its-type`
3eb38a15e): no test holds a reply whose `ty` is undefined. Every reply held whole as the run is typed
`Anything`, from one of two sources:

- **The source says `Anything`:** a method of a known class replying `Anything` (`:~Box2.get`,
  `:~K.replyAnything`, `:~EchoAnything.echo`, `:~Sub3.put`, `:~Out.lam`; `types/value_types`,
  `functions/reply_untyped_names`, `types/reply_programs`). One value, `Anything`.
- **A send to a receiver with no shape,** now a compile error, each test coercing or become a
  compile-error test:
  - `a.who()`, `b.who()` on `Actor`: `classes/public_class.test.js` ("public class in its own file can be
    a superclass");
  - `w.get()` on `Actor` and on `Anything`: `classes/public_class_across_files.test.js` ("type values
    cross to and from a class in another file");
  - `w.get()`, `w.add()` on `Anything`: `functions/reply_untyped_names.test.js`, `types/reply_programs.test.js`
    ("a call on an actor replied through anything", "a reply of a call through a cell, a class or
    anything"), and the reply-shape matrix's row of that name (`__tests__/front/types/reply_shapes.js`);
  - the same programs again in `syntax/mutation.test.js`;
  - `k(8)`, `k(9)`, `k.get()` on `Actor`: `classes/actor_value.test.js` (`@buildReturned`, `@buildInCell`,
    `@askInCell`, `ask`); its binds that only hold, pass or compare (`@annotated`, `@pass`, `echo`) stay.

Open in the note, to check first: whether `as` takes a class as the shape (`a as @Box`); no test
coerces an actor to a class yet. A gap there is this ticket's to close, not a reason to refuse.

Added to Done when: a send, a construction included, to a receiver typed `Actor` or `Anything` fails to
compile, and coerced to a shape compiles and replies its shape's type; `front` tests for both.

Next: the send refusal and the coercion to a class; `wholeTy` (src/as_check.js), `Anything` staying
`Anything`; the listed tests; then `precomputeGuardedFnCall` (rust) taking the call's own reply type, and
`REST_RUN`'s readers.

## Done

On the parent's branch, `t/every-name-and-call-has-its-type`, as its own commit.

- **The refusal is the typer's** (src/typing.js `send`, `call`), where the receiver's shape is looked for:
  a call or a construction on `Actor` or `Anything` that no shape covers throws
  `Cannot call 'who': 'a' is Actor, which gives no ops to send. Coerce it to a shape with 'as'`
  (`Cannot build with it: …` for a construction). A receiver has a shape (`shapeOf`) when it's `self`, a
  `*` param (a profile inferred from its uses, checked where it's given), a granted entry
  (`x *Integer`), a param or class coercion with a written interface (`inner { @double … }`,
  `d = inner as { … }`), a constructor's profile and what it builds, or a name bound to a sub-service
  (`x = Svc.s`, which keeps its document). The measurement showed these typed `Actor` too.
- **Coercion, the note's open item:** `as` takes a public class (`(a as @Box).who()`, `b = a as @Box`); the
  typer reads a receiver's or a callee's claim (`attestedAsEnc`, which it ignored, typing
  `(a as Box).who()` `Anything`); a callee claimed a class builds an actor sent to by it (`m = (k as @Box)(7)`: `m` is held
  `Actor`, as the address it is, its calls typed by `Box`; typed `Box`, erlang calls it as a child, filed); a body's bind takes an interface (`x = y as { get () -> (Integer) }`), kept as text and encoded
  as a dependency's is (`interfaceDoc`), its calls typed by it and a function it lacks refused.
- **Held whole:** `wholeTy` (src/as_check.js) gives `Anything` as one `Anything`, a reply with no type an
  internal error; so does a merge of spreads with no shape. Rust's guarded call
  (`precomputeGuardedFnCall`) takes the call's own type. Nothing writes `REST_RUN`, taken out.
- **Left as it is, for you:** an entry's read or set on an `Actor` (`a[k]`, `cam/entry_address.test.js`)
  still compiles: it's `$get`/`$set` to the entry's own address, which every entry answers, and no
  interface can write an entry. Whether that's a send to `a` is yours to say.
- **Converted:** the measurement's tests, coerced (`actor_value`, `public_class`,
  `public_class_across_files`, `instance_lists`, `reply_untyped_names`, `reply_programs`,
  `reply_harvested_reads`, the matrix's rows, `written_param_type`, `call_to`); a bare `List`'s elements
  are `Anything`, so `instances`, `remote_call_binds` and `peer_list` type theirs; `remote_call_binds`'
  `@runNamed`, an error at run time, is a compile error.
- **Filed:** `fix-a-bind-narrowing-an-actor-to-its-class-errors-at-run-time` (`b @Box = a`, `b = a as @Box`,
  every target, on `main` too), `fix-an-actor-built-through-a-coerced-class-or-a-singleton-held-as-anything-is-sent-wrong`
  (erlang, rust), `fix-a-self-slot-in-a-reply-is-typed-actor-not-its-class` (`(a, k) = b.pair()`: `a` is
  `Actor`, its call coerced in `public_class`), all in Exterminate. A singleton isn't a type:
  `(k as s).get()` is "No type for this DotCallExpr", not refused by name.

Tests: `__tests__/front/types/a_send_needs_a_shape.front.test.js` (each coerced reply's type; each
refusal); `__tests__/types/a_send_needs_a_shape.test.js` (coerced to a class and to an interface, every
target).

### Probed

js / erlang / rust, `main` (1dcb33de6) against the branch.

| Form | `main` | branch |
|---|---|---|
| `a.who()`, `a Actor` (a param, a bind) | compiles, replies `Anything` | refused |
| `a.who()`, `a Anything`; `over(cs) (c) -> c.n()`, `cs List` | compiles | refused |
| `k(8)`, `k Actor` | compiles | refused |
| `(a as @Box).who()` | parse error | `Text`, replies ✓ ✓ ✓ |
| `(a as Box).who()`, a private class | compiles, typed `Anything` | `Text` |
| `x = y as { get () -> (Integer) }; x.get()` in a body | parse error | `Integer`, replies ✓ ✓ ✓ |
| `x.nope()` on that `x` | (parse error) | refused, `Available: get` |
| `m = (k as @Box)(7); m.get()` | parse error | `m` `Actor`, `get` typed by `Box`; ✓ ✓ ✓ (`actor_value`) |
| `b @Box = a`, `b = a as @Box` | an error at run time (`as` a parse error) | the same (filed) |
| a singleton through `Anything`, coerced to an interface | rust goes out on the wire, uncoerced | the same (filed) |
| `x = Svc.s; x.get()`, `x.inner.ping()` | compiles, typed `Anything` | typed by the document |
| `(a, k) = b.pair(); a.get()`, a `self` slot | compiles | refused (filed) |
| `a[k]`, `a[k] <- v`, `a Actor` | compiles | compiles (above) |

