---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-lambda-given-to-an-instance-other-than-as-a-call-s-arg
---
# A lambda given to an instance other than as a call's arg

Follow-up of `a-function-value-passed-to-a-class-s-function-errors` (2026-12-09), whose decision
is notes/lambda-address-from-an-instance-2026-12-09.md: an actor's lambda passed into an instance
it holds reads `#<..:r:@0>` there, and a call through it goes up.

That ticket translates a lambda given as an arg of a call on the instance (positional or named,
or in a List arg on erlang). Not yet:
- **A construction's arg:** `k = K(f: () -> 1)`, a class param holding a function.
- **A field of a value passed in:** `k.f(R(g: () -> 1))` (js translates only the args themselves).
- **Rust, a lambda called after the call that gave it:** rust finds the holder on its stack of
  states set aside (`bv_up_call`), right while the holder waits on the call into the instance;
  one the instance stores (in a cell) and calls on a later message from someone else would find
  the wrong actor, or none. Js (the binding) and erlang (the spawn context) hold the holder itself.

Each with a test on every target, and its notes' open line answered.

## Done

On `t/a-lambda-given-to-an-instance-other-than-as-a-call-s-arg`. The note
(notes/lambda-address-from-an-instance-2026-12-09.md) says where a lambda crosses in, that its
holder is fixed when the instance is built, and that one replied back comes a `..` less; its
Open section is answered and gone.

- **A construction's arg:** translated as a call's is. Js: `#_down` split into `#_downArgs`
  (a construction's args, `downVals`; literals skipped). Erlang: `erlDownArgs`, `bv_fn_down_` on
  the spawn's args (both construction sites). Rust: `rustDownArgs` on `_init_args` (built first:
  a lambda among them stores its captures). Rust's construction args inlined a lambda as its body
  (`1`): one builder (`rustInitArgs`, for the two copies in expressions.js and statements.js)
  writes it as its address.
- **A field of a value:** js's `#_downArgs` reaches into a value at any depth (it took only the
  args and a named bag's fields). A call through a field holding a `..` address posted it out;
  it goes up now: js `#send`/`#fire`/`#_read` take `#<..:` as they take `#<:`, through
  `receive`; erlang's reference-field call has a `#<..:` arm to its class's `self_send`; rust
  `rustUpArm` (`bv_up_call`) on its three reference-field call sites.
- **Rust, called later:** an instance's state keeps the actor that built it (`__holder`);
  `bv_up_call` walks those, one a `..`, instead of the stack of states set aside, which named
  whoever was calling in (another instance, through a param, ran the lambda at that one).
  A launched call's payload is translated too (`classCall`).
- **Back up, found probing:** a lambda the instance was given and replies to its holder
  (`@get = { return f }`) came back `#<..:r:@0>`, which the holder couldn't call (js and erlang
  called it on `main`): js `#_fnUp` (`#childSend`'s `mine`, `#_childRead`'s replies), erlang
  `bv_fn_up_` (`bv_inst_call_`, `bv_child_call_`), rust `bv_fn_up` (`child_*_dispatch_at`, from
  its holder). Two levels down and back, and named, too.
- **Erlang, found probing:** a construction in a lambda (`w = () -> K(() -> 7).call()`) took `K`
  for a captured name and didn't compile (on `main` too): class names aren't captured
  (`erlCollectFreeVars`).
- Tests on every target, `functions/lambda_value.test.js` ("a lambda given to an instance other
  than as a call's arg"): a construction's arg, positional and named; passed on to the instance's
  own construction; capturing a name; in a lambda; replied back; a field of a value; kept and
  called later, by us and through another instance.
- Filed (To Do): `a-cell-typed-as-a-function-s-signature-isn-t-called`,
  `rust-a-term-holding-a-lambda-that-captures-doesn-t-build-in-a-cell`,
  `a-function-value-in-a-list-can-t-be-typed-or-called` (a List's item, the ticket's third
  crossing, has no form to write).

### Probed

| Shapes | Target | `main` (795d48d2) | Branch |
|---|---|---|---|
| the describe's cases | js, browser, erlang | `ex: error`, or the call posted out (`to: ..:field:@0`) | replies |
| the same | rust | `ex: error`, or posted out | replies |
| a construction: in a class's function, its reply named, inline (`K(…).call()`), as the tail, typed bind, capturing, in a guard; a term holding a lambda as a construction's arg, called with an arg; a field's lambda as the tail; kept by a launched call (`l.store(…)...`) and called later | js, erlang | `ex: error` | replies |
| the same | rust | `ex: error` | replies (the capturing ones didn't build until `rustDownArgs` bound the args first) |
| a construction in a private function; in a lambda | js, rust | `ex: error` | replies |
| the same | erlang | doesn't compile (`K` unbound) | replies |
| a lambda given, replied back and called (`g = k.get(); g()`) | js, erlang | replies | replies (it didn't, before `#_fnUp`/`bv_fn_up_`) |
| the same | rust | `as Integer: got null` | replies |
| the same two levels down, bare and named | js, erlang | replies | replies |
| the same | rust | fails | replies |
| the given lambda replied to the client (`return k.get()`) | js, erlang | `#<:raw:@0>` | `#<:raw:@0>` |
| the same | rust | `5` (the lambda inlined as its body) | `#<:raw:@0>` |

Not probed: a lambda in a List crossing in (no form, filed); an instance's own lambda replied to
its holder (`#<:~K:1:…>`, notes/lambda-address-2026-11-30.md, unchanged here).
