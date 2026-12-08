---
created: 2026-12-07
commit: https://github.com/cambistry/brevity-lang/compare/main...t/js-a-list-mapped-from-instance-calls-in-a-class-replies-a-cons-list
---
# js: a List mapped from instance calls in a class goes out as a cons list

Found working `fix-reactive-reads-through-instances-lose-subscriptions`. On `main` too.

A class's function that maps its held instances' calls, replied by the file actor, goes out on js
as a linked list (`{"head": "b", "tail": {"head": "c", "tail": []}}`). Erlang and rust reply
`["b", "c"]`.

```brevity
P = *(@name: Text) -> {
  links *List[L] = []
  @label = { name }
  @meet! = (o P) -> { links <- List.append(links, L(o)) }
  @names = { List.map(links) (l L) -> { l.name() } }
  @ups = { List.map(links) (l L) -> { l.isUp() } }
}
L = *(peer P) -> {
  up *Boolean = true
  @name = { peer.label() }
  @isUp = { up }
}
a = P(name: "a")
b = P(name: "b")
c = P(name: "c")
@link! = {
  a.meet!(b)
  a.meet!(c)
}
@names = { a.names() }
@ups = { a.ups() }
```

`link!`, then `names`: expected `[["b", "c"]]`; js replies the cons list. On `main`, `ups`
(`[[true, true]]`) goes out as one too.
