---
created: 2026-12-31
after: a-body-s-cell-written-by-a-function-it-passes-fails-in-two-places
---
# Fix: erlang: a cell param written by a function in its function, in a class's handler, errors

From the review of `a-body-s-cell-written-by-a-function-it-passes-fails-in-two-places` (2026-12-30). That
child captures a cell param by its cell (`given`, src/captures.js) and erlang reaches it in a fun written
in a fun (`outerRefs`): at file level, right; in a class's handler, an error. On `main` (748ed2e87) erlang
errors at file level too; on `t/a-function-value-reaches-the-function-it-names`, only in a class.

Problem:

```brevity
fire! = (f () => ()) -> { f() }
K = () -> *{
  @param! = {
    m *Integer = 1
    bump! = (x *Integer) -> {
      f! = { x <- x + 10 }
      fire!(&f!)
    }
    bump!(*m)
    return m
  }
  @paramLam! = {
    m *Integer = 1
    bump! = (x *Integer) -> {
      fire!(() -> { x <- x + 10 })
    }
    bump!(*m)
    return m
  }
}
kk = K()
@param! = { return kk.param!() }
@paramLam! = { return kk.paramLam!() }
```

```
→ { id: '1', op: 'param!', fr: 'c' }
js, rust  ← { id: '1', re: 11, ty: 'Integer', to: 'c' }
erlang    ← { id: '1', ex: { 'param!': 'error' }, to: 'c' }
→ { id: '2', op: 'paramLam!', fr: 'c' }
js, rust  ← { id: '2', re: 11, ty: 'Integer', to: 'c' }
erlang    ← { id: '2', ex: { 'paramLam!': 'error' }, to: 'c' }
```

Expect: both reply 11 on erlang, as on js and rust.

Tests: both in `__tests__/functions/body_cell_written_by_a_passed_function.test.js`, every target.

## Waits on

- `a-body-s-cell-written-by-a-function-it-passes-fails-in-two-places` (Accepted, not landed; on `t/a-function-value-reaches-the-function-it-names`): it captures a cell param by its cell (`given`, src/captures.js) and fixes the file-level case on erlang. The class's handler is the case left, on top of that capture.
