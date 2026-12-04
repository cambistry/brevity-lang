---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/47acd5adba1261e9212e771aa91a497290681db2
---
# Fix: a call given as a construction's argument gives its value

Found building the real board (`board-bv-s-file-parts-should-use-file-and-dir-views`). A call
given as a type construction's named argument isn't taken as its one value, on any target:

```brevity
type M(status: Text | null, created: Text | null)
pick = (k Text) -> k
@c = {
  m M = M(status: pick("s"), created: "x")
  return m
}
```

- js: `status` holds the call's reply Object (`{ positional: ['s'], … }`), and a typed bind of
  it fails (`as M: got :M`);
- erlang: `status` is `null`;
- rust: the program doesn't build.

The same with a type's function (`F.f("s")`). Bound first (`s Text = pick("s")`), it works.
Related: an entry key computed by a call (`tickets[fileOf(slug)]`) took the reply Object into
the address; the Dir lowering binds such a key first (`src/type_namespaces.js`, `bindKey`), but
the general path is the same, a local call as an operand isn't unwrapped
(`src/codegen/send_operands.js` marks only sends).

Want: a call's value wherever a value is taken, construction args first, on every target, with a
test on all three.

## Found while fixing (2026-12-01)

rust took a local call's value as a field already; its build failure here came from the repro's
`F.f`, an `if` of `null` and a Text, which is `rust-can-t-build-an-if-of-null-and-a-value`
(Exterminate). js passed the call's reply Object and erlang lost it to `null`: both fixed.
