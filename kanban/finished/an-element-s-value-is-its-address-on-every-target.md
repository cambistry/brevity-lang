---
created: 2026-11-30
---
# An element's value should be its address on every target

Found in `fix-reactive-interpolation-in-a-self-as-element-clause`.

```brevity
use :node = "Scene"
Box = *(initial Text) {
  text *Text = initial
  @make = () -> <node>{{ text }}</node>
  as node = () -> <node>[{{ text }}]</node>
}
@made = {
  b = Box("ready")
  el = b.make()
  return el
}
@shown. = {
  b = Box("ready")
  shown = b as node
}
```

Today: on js an element's `$new` is awaited and the element's value is the address its reply
names. On erlang and rust the `$new` is sent without waiting and the value is null: `@made`
replies null, and `b as node` fails on rust (`bv_as_reply`: "no as clause") and gives null on
erlang.

Want: on every target, an element's value is its address, from its `$new`'s reply. Every
rust and erlang test that makes an element and doesn't answer its `$new` then waits on it.

Done when: `@made` replies `#<Scene:node:1>` (the reply's address) on every target, and
`__tests__/xml/class_reactive_hole.test.js`'s projection case goes on, after the `$new`, to the
host reading the hole (`{ op: '@0', to: ':~Box:1', from: 'Scene' }`, answered `ready`).
