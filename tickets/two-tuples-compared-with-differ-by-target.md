---
created: 2026-12-16
---
# Two tuples compared with `==` differ by target

Found readying `overloads-are-tuples-a-the-paren-syntax`; `main` (24f74135) does the same.

```
@boundEq = (n Integer) -> {
  a = (n, 2)
  b = (n, 2)
  return a == b
}
```

`op: [[1], 'boundEq']`: js `re: false`, erlang `re: true`, rust doesn't build
(`binary operation == cannot be applied to type BvObject`). `return () == ()` on the branch: the
same three. `(1, 2) == (1, 2)` written in place is a parse error ("Expected RBRACE, got EQ").

Done when: `==` and `!=` on two tuples compare them by their values on every target, or are
refused, by the user's word; runtime tests on every target.
