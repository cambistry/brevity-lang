---
created: 2026-12-19
---
# A recursive function with a clause added overflows the compiler

Found working `an-overload-is-extended-only-before-it-s-referenced` (2026-12-19), on `main`
(a87d98fb), every target:

```brevity
g = (n Integer) -> if (n > 0) g(n - 1) else 0
g << (s Text) -> 1
@go = () -> g(3)
```

Compiling throws `Maximum call stack size exceeded`. Without the `<<` clause it compiles. A clause
calling the overload it's in is no reference before the extension (it calls the whole overload
when it runs), so this should compile under that ticket's rule too.

## Want

- The program compiles and `go` replies `0` on every target; `g("a")` replies `1`.
