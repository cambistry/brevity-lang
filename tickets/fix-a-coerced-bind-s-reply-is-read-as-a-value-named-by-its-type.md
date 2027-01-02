---
created: 2027-01-02
after: fix-a-coercion-s-interface-is-read-by-another-syntax-at-file-and-class-level
---
# Fix: a coerced bind's reply is read as a value named by its type

Found working `fix-a-call-through-a-coerced-bind-is-checked-against-its-interface-only-as-a-statement-s-value`.
On `main` (d105e0bb2).

Problem: through a bind coerced at file or class level (a `ServiceCoercion`), an interface's reply
`-> (Integer)` is typed `(Integer: Anything)`, one value named `Integer`; through one coerced in a
body (an `Assign`, its `interfaceDoc`) it is `Integer`.

```brevity
pass = (x Anything) -> x
fl = pass(5) as { get (key: Text) -> (Integer) }
K = (inner Anything) -> *{
  d = inner as { get (key: Text) -> (Integer) }
  @k = { return d.get(key: "a") + 1 }
}
@file = { return fl.get(key: "a") + 1 }
@lone = { return fl.get(key: "a") }
```

```
@k, @file  '+' adds numbers, or joins two Texts or two Lists, got a (Integer: Anything) and an Integer
@lone      'fl.get()' gives several values, standing alone as the reply: several values are placed by '...'
```

Expect: the reply is `Integer` however the bind is coerced: each compiles, `@k` and `@file` reply
`a`'s value plus 1. src/typing.js `docOf` gives a coercion's `constraint` as its signatures as they
are; the interface doc's path reads the reply as a type.

Tests: a `front` test of the reply's type at file and class level, in `front/types/coercion_interface`.

## Waits on

- `fix-a-coercion-s-interface-is-read-by-another-syntax-at-file-and-class-level` (Accepted, not landed; on `t/a-send-is-checked-against-its-shape`, 3a8ff9ef7). The cause is there: a file- or class-level coercion is a `ServiceCoercion`, its interface read by `parseServiceConstraint`, which gives `-> (Integer)` as `returns: [{ name: 'Integer', type: null }]`; a body's is read as a document (`parseInlineIface`), `returns: [{ name: null, typeEnc: 'Integer' }]`. That ticket reads both as the body's. Once it lands: check the example, and close this one or fix what's left.
