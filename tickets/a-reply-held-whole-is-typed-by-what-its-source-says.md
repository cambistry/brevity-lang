---
created: 2026-12-23
blocked: design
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
