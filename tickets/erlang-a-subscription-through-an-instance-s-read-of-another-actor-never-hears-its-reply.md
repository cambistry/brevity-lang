---
created: 2026-12-13
commit: https://github.com/cambistry/brevity-lang/compare/main...t/erlang-a-subscription-through-an-instance-s-read-of-another-actor-never-hears-its-reply
---
# Erlang: a subscription through an instance's read of another actor never hears its reply

A function a subscription answers reads another actor through an instance it holds: on erlang,
the reply to the instance's `$sub` never reaches the subscription, its first value or later
ones. js, browser and rust hear both. A direct read (`@heard = { Store.count("a") }`) works on
erlang; so does a read through an instance of an in-process subject
(`__tests__/classes/instance_reactive_reads.test.js`). Found while working
`the-bv-board-builds-and-runs-on-rust`; it fails the same with `main`'s erlang codegen.

```brevity
use Store = "/store"
Col = *(@name: Text) -> {
  @size = { Store.count(name) }
}
col = Col(name: "a")
seen *Integer = 0
@heard = { col.size() }
sub @heard, (n Integer) -> { seen <- n }
@seen = { seen }
```

With `/store` serving `count: [{ args: ['Text'], re: ['Integer'] }]`: construction posts
`{ id: '1', op: ['a', '$sub'], ty: ['Text'], from: ':~Col:1:size', to: '/store:count' }`;
reply `{ id: '1', re: 1, ty: 'Integer', from: '/store:count', to: ':~Col:1:size' }`, then
`seen`: js replies 1, erlang 0. A reply without that `to` (or with `:heard`) leaves erlang
answering nothing at all, `seen` included.

The instance's read goes out through its outer actor (`bv_outer_call_`, src/codegen/erlang/preambles.js),
which keeps later replies for it (`pending_subscribe` → `bv_notify`); where the first reply and
the instance's dependency part ways isn't traced.

## Want

The subscription hears the instance's read's replies on erlang, first and later, with a test
on every target (in `__tests__/classes/`, beside `instance_reactive_reads`).

## Done

- Traced: the instance does get its read's first reply (`1`), and replies to the file actor; the
  file actor's subscription's first answer then ran the wrong callback. The file actor numbers
  its own subscription `1`, the instance numbers its wire `$sub` `1` in its own process, and
  posting the instance's `$sub` (`bv_outer_post_`) stored the instance's forwarder under
  `{pending_subscribe, <<"1">>}`, over the subscription's own. So `seen` was never set, and each
  later reply went to the instance's forwarder alone.
- Erlang (src/codegen/erlang/preambles.js, program.js): a class's `$sub` posted by its file
  actor is kept under the class's scope and its id (`{To, Id}`, as line waiters already are);
  a wire reply finds it by its `to` (`bv_reply_sub_key_`), else by its id as before. An `ex` ends
  the one it names the same way.
- Test: `__tests__/classes/instance_remote_reactive_reads.test.js`, every target: the ticket's
  program, the read's first reply and a later one heard.

### Probed

| Case | `main` | branch |
|---|---|---|
| the ticket's program, first reply `1`, then `seen` | erlang `0`; js, rust, browser `1` | `1`, all four |
| a later reply `5`, then `seen` | erlang `0` | `5`, all four |
| erlang `classes/`, `keywords/`, `cam/` | pass | pass (1786) |

Not probed: a reply with no `to` naming the instance (it's routed by its id, as on `main`).
