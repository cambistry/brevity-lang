---
created: 2026-12-16
---
# A function passed to another file actor is refused `unhandled`

Found reviewing `erlang-and-rust-a-file-actor-s-init-read-of-another-of-its-app-s-actors-fails`, on
js and erlang, on `main` and that branch alike (rust not run):

```brevity
\ model/s.bv
@f = (f () -> (Integer)) -> { return f() }
```

```brevity
\ model/m.bv
use S = "/model/s"

g = () -> 5
r Integer = S.f(&g)

@r = () -> r
```

```brevity
\ __main__.bv
use M = "/model/m"

@go = () : Integer -> M.r
```

`/model/s` answers `m`'s call with `ex: { f: "unhandled" }`: the function value doesn't match
`f`'s param. Wants `r` = 5. The closest ticket,
`a-private-function-passed-by-name-to-an-instance-errors-on-erlang-and-rust`, is an instance's,
not a file actor's.

It is also the case that tests the body's holding: `s` calls `g` back while `m`'s body waits on
the reply. Requests to `m` are held until its body has run (the host's contract), so the callback
may deadlock once the call is accepted; that's a design question to raise then.

## Work

- The function value accepted by a file actor's function param, and called back, on every target.
- Test (opre, js, erlang and rust): the app above, `go` replying 5, the call made in a body and in
  a handler.

## Decisions (2026-12-18, in building it)

- **The host translates an address carried in a value** between two of the app's actors, as it
  translates `fr` (notes/functions-as-values-2026-11-27.md: "an address in a value is relative to
  the actor that holds it"): the sender's own `#<:~g>` arrives as `#<<sender>:~g>`, and one
  naming the receiver arrives as `#<:…>`. By the value's tag (`%f` and every non-Text tag), never
  a Text.
- **A call through another actor's function value is sent to that actor,** its last token the op
  (the note's open "`#<x:@N>` sends to that actor"), on every target.
- **A function of an actor's whose value has left it is answered at its address from outside,**
  as an instance is once published (`instance-address-at-new-2026-11-30.md`); a call to `:~g`
  before then stays `unhandled`. Its privacy toward a plain `~g` call is unchanged.

## Decided (2026-12-18, the user, on unblocking)

- **(a): a body's own function value, passed out, is answered while the body runs.** A call at a
  function value the body has passed out is admitted before the body ends, as the reply to the
  body's own call reaches it: the callback is causally inside that call. Every other request to
  the actor still waits for the body (opre/README.md).
- **The callback calls the value that was passed, not the name.** `S.f(&g)` hands over the
  function as it stands at that line, with the names it reads as bound there; it's addressed as
  that value (one address per binding, as a lambda's `@N` is), never resolved by the label `~g`
  in a scope still running. In a handler this holds already: `g = 5`, `fn = () -> g`, `g = 6`,
  `fn()` replies 5.
- **At file level, a function passed out in the body reads only names bound before that line:**
  reading one bound after it (`fn = () -> r`, then `S.f(&fn)`, then `r = 5`) is a compile error.
  A file's functions otherwise read names bound after them (a handler runs once the body has), so
  this is the one case the passing line bounds. The user: "this is not a scripting language --
  this is all compiled."
- Not taken: (b) the host naming the deadlock; (c) leaving it to the program.
- Related, the user (2026-12-18): a function or constructor is never bound again (bug
  `a-function-bound-again-in-a-body-compiles`), and an overload isn't extended after it's
  referenced in a scope (`an-overload-is-extended-only-before-it-s-referenced`, To Do;
  notes/overload-extended-before-reference-2026-12-18.md). Both keep "the value that was passed"
  one function.
- The admission rule outlasts the ticket: into `notes/` before it closes, beside opre/README.md's
  holding rule.

### State when it was blocked

The handler case works on js, erlang and rust (`__tests__/opre/callback`, "from a handler").
The body case waits on a question.

Also found, for the body case: on erlang the body sends the value bare (`op: { f: "~g" }`), not
`#<:~g>`: a body's (`start`/`main`) function value isn't written as an address, where a
handler's is. To fix with it.

Done: host translation; far calls through a value (js `#selfSend`, erlang `self_send` /
`bv_far_send_`, rust `bv_call_fn` via `bv_held_send`, rust's await machinery for an actor taking
function values); the publish-gated admission (js `#_fnOut`, erlang `bv_fn_note_`/`bv_fn_admit_`,
rust `fn_out`/`bv_fn_admit`); `_bv_scalar_map` visits a `%f` value. The "from the body" test
fails (times out) until the question is settled. Next: the answer, the erlang body fix, then the
self-review probe (an instance's function value, a lambda, a function value replied rather than
passed, args through a far value).
