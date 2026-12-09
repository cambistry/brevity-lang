---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-lambda-over-a-list-of-actors-replies-wrong
---
# A lambda over a list of actors replies wrong

From the review of `an-instance-passed-to-an-actor-param`.

```brevity
@Box = *{ @who = { return "public" } }
@go = {
  xs List[Text] = List.map([@Box()], (b Actor) -> b.who())
  return xs
}
```

Expected `re: [['public']]`. js replies `[[['public']]]` (each element the call's reply, wrapped),
erlang `[[null]]`. The same with the param `Anything` or `@Box`, on `main` before that ticket:
a call on an actor inside a list function's lambda isn't unwrapped as one in a body is
(`onUntyped`, src/as_check.js, skips lambdas), and erlang's lambda param isn't read back to the
process.

Tests: `List.map` and `List.filter` over instances, the param `Actor`, `Anything` and the class,
every target.

## Done

- A lambda's value that is another actor's reply to a call is forwarded, on each target, as a
  remote send's was: js `isSendCode` (a child's `#childSend` and a held actor's `#_sendHeld`
  among them; classes.js), erlang `packedReplies` (`lambdaValueReply`, program.js), rust's inlined
  map `instancePackedReplies` (expressions.js). The List function takes its one value.
- Erlang reads a lambda's (and any function's) `Anything` param back to the process, as an untyped
  or `Actor` one (`mayHoldBuiltActor`).
- Rust: a send as an operand whose reply type isn't known (a call on an `Actor` or `Anything`)
  gives its packed reply's one value, as a typed one is converted (`genRustExprBody`); a filter's
  `b.who() == "public"` compared the packed reply.
- `classes/instance_lists.test.js`, "a List function over instances, its lambda calling each",
  every target: `List.map` with the param the class, `Actor`, `Anything`, and a block lambda;
  `List.filter` with each, and `List.find`. Probed also: a bound lambda called (`f(@Box())`), and
  an operand in a body (`b.who() == "public"`, `"#{b.who()}!"` with `b Actor`), passing on js,
  erlang and rust before and after.

## From review (2026-12-09)

- **A conflict to settle when it's refreshed or landed:** `mayHoldBuiltActor`
  (src/codegen/erlang/statements.js). `main` (d051ea69) reads a union's members there; this branch
  adds `Anything` to the one-line form it replaced. Keep `main`'s, with the one clause:

  ```js
  const ours = (t) => t === 'Anything' || t === 'Actor' || (ctx?.program?.actors || []).some(a => a.name === classNameOf(t) && !a.singletonOf && !a.membersOf);
  ```

  Probed so resolved, merged onto `main` 94caf540: this ticket's tests pass on js, erlang and rust.
- Left, filed as `rust-a-concat-of-a-call-on-an-actor-is-quoted` (To Do): `b.who() + "!"` on rust.

