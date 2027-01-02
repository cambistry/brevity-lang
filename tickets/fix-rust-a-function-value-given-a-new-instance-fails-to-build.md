---
created: 2027-01-02
---
# Fix: on rust, calling a function value with a newly built instance fails to build

Problem: on rust the generated program doesn't compile (cargo E0499, a value borrowed mutably twice) where a
function value is called with an instance built in its args. js and erlang run it. Found probing
`wire-values-carry-their-types-in-their-heads`; `main` (7f30009b5) fails alike.

```brevity
Box = () -> *{ @v = () -> 1 }
@call = (f (Box) -> (Integer)) -> { return ...f(Box()) }
```
```
js, erlang:
→ { id: '4', op: { call: '#<c:~k>' }, ty: ['=f', { args: ':~Box', re: 'Integer', writes: false }], fr: 'c' }
← { id: '1', op: { '~k': '#<:~Box:2>' }, ty: ':~Box', to: 'c:~k' }
rust: cargo build fails (E0499), the actor never starts
```

Expect: rust builds it and sends as js and erlang do. Check the same arg given to an own function and to a
remote op, and an instance bound to a name first (`b = Box(); f(b)`).
