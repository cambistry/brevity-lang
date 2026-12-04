---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/f83e92c569f1120c336e04fa475281db4e9bcbaf
---
# Fix: a List of a type goes on the wire in its wire form

Found building the real board (`board-bv-s-file-parts-should-use-file-and-dir-views`, its
tickets actor's `@all`). One value of a type is replied in its wire form, a List of them isn't:
each element keeps the runtime's `__type`. On js, erlang and rust alike:

```brevity
type T(a: Text)
xs *List[T] = [T(a: "x")]
@all = () -> xs        // re: [[{ __type: ':T', a: 'x' }]], ty: ['List[T]']
@one = () -> T(a: "y") // re: [{ a: 'y' }], ty: [':T']
```

Want: each element of a List of a type in the wire form one value of it has (`re: [[{ a: 'x' }]]`),
on every target, wherever a value goes out (a reply, an arg), with tests on all three. js:
`wireValue` and the reply slots turn a List into an array without converting its elements
(`src/codegen/javascript/expressions.js`); a `.map(_bv_to_wire)` fixes it there.
