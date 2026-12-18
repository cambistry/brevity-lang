---
created: 2026-12-18
---
# A class profile's bare positional type is read as a param's name

Found working `a-params-document-writes-an-optional-param-as-question-mark`; the same on `main`
(6810718d).

```brevity
use Thing = "./thing" as *(Integer, a: Integer) -> { get () -> (value: Integer) }
@go = () -> 1
```

Compiles; the params document shows `*(Anything, a: Integer)`: `Integer` is taken as a param
named `Integer`, of no type. In a function header the same is refused ("Param 'Integer' has the
name of a type in scope — a type name is reserved; rename the param").

Want: a profile's positional entry is read as a function header's is (a type name alone refused,
or the type of an unnamed param if a profile takes those: see how interface text writes
`get (Text) -> …`), the same on every path that reads a profile; a test.
