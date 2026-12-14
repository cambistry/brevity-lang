---
created: 2026-12-13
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
