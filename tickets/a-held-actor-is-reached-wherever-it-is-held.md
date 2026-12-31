---
created: 2026-12-29
children: a-set-on-a-held-actor-or-an-outer-cell-is-lost, a-held-actor-isn-t-asked-for-the-type-wanted, erlang-a-call-on-or-in-an-instance-fails-in-three-places, rust-a-call-on-a-replied-actor-or-a-writer-s-self-fails, an-instance-made-in-a-class-s-handler-and-replied-out-answers-wrongly, fix-a-self-slot-in-a-reply-is-typed-actor-not-its-class, a-chained-call-on-an-actor-s-reply-at-file-level-fails-at-load-in-the-browser, fix-a-pipe-s-condition-clause-beside-a-send-to-an-instance-fails-as-it-runs
commit: https://github.com/cambistry/brevity-lang/commit/c95f6d720187c016c97f3219c63384ee1648d9af
---
# A held actor should be reached wherever it is held

Today: a set, a call or an `as` on an actor held by a file, a class, a union, an `Anything` or a reply isn't sent to it, or never comes back.

Expect: which actor a set, a call or an `as` goes to is decided once, in the front end, and every target reaches it.

## Order

Its 12 open bugs were merged into these 5 (2026-12-29): the front end and js first, then erlang and rust.

| Ticket | Bugs merged | Where |
|---|---|---|
| `a-set-on-a-held-actor-or-an-outer-cell-is-lost` | 4 | front, js, erlang, rust |
| `a-held-actor-isn-t-asked-for-the-type-wanted` | 4 | front, js, erlang, rust |
| `erlang-a-call-on-or-in-an-instance-fails-in-three-places` | 4 | erlang |
| `rust-a-call-on-a-replied-actor-or-a-writer-s-self-fails` | 3 | rust |
| `an-instance-made-in-a-class-s-handler-and-replied-out-answers-wrongly` | kept as it is | js, rust |
| `fix-a-self-slot-in-a-reply-is-typed-actor-not-its-class` | added 2026-12-29 | front |
| `a-chained-call-on-an-actor-s-reply-at-file-level-fails-at-load-in-the-browser` | added 2026-12-29 | front, js |
| `fix-a-pipe-s-condition-clause-beside-a-send-to-an-instance-fails-as-it-runs` | added 2026-12-29 | js, erlang |

`fix-a-bind-narrowing-an-actor-to-its-class-errors-at-run-time` and `rust-an-inlined-body-s-actor-set-reads-an-undefined-sctx` were merged in too (2026-12-29), and `fix-an-actor-built-through-a-coerced-class-or-a-singleton-held-as-anything-is-sent-wrong` split between the erlang and rust tickets.

## Before landing (from the review of `a-chained-call-on-an-actor-s-reply-at-file-level-fails-at-load-in-the-browser`, 2026-12-30)

Which kind of call a receiver is (a call whose reply is an actor, waited for and taken as its one value) is
decided in each codegen from the AST shape: js `isSendCode` and `awaitSendValue`
(src/codegen/javascript/expressions.js), rust `instancePackedReplies`, erlang `packedReplies`. That child's
Cause put it in the front end (`to`); notes/codegen-decides-nothing-2026-12-22.md. It is lowered to the front
end, every target reading it, before this parent lands.

Done (2026-12-31), folded into child 5's commit (`an-instance-made-in-a-class-s-handler-and-replied-out-answers-wrongly`):
the front end marks a member call whose receiver is a member call with an address (src/call_to.js
`lowerMember`: `to.reply`, contracted on `Address`, its printer and front test in
`functions/call_to.front.test.js`). js (`awaitSendValue`), erlang (`bv_object_one`) and rust (an instance's
receiver, a typed bind of the call) read `to.reply` in place of the receiver's AST shape and js's
`isSendCode`. Each target still takes the one value from its own reply's form: rust's `instancePackedReplies`
says whether its code gives the reply packed. Across js's whole suite every receiver so marked was a send
(logged: `childSend` ×2, a dependency's `send` ×1), so js awaits it always.
