---
created: 2027-01-02
after: fix-a-pointer-cell-to-a-public-class-is-refused-as-a-value
---
# Fix: a pointer param of a public class (`x *@Box`) doesn't parse
Follow-up of `fix-a-pointer-cell-to-a-public-class-is-refused-as-a-value` (review, 2027-01-02).

Problem: `*@Box` is a pointer as `*Box` is, and a cell `r *@Box` works, but a param of that type doesn't parse:
```brevity
@Box = (n Integer) -> *{
  @get = () -> { return n }
}
@grant = {
  r *@Box = @Box(9)
  put! = (x *@Box) -> { *x <- @Box(10) }
  put!(*r)
  return r.get()
}
```
On js, erlang and rust: "Expected ',' between params, got AT (line 6)". `(x @Box)` parses, and `(p *T)` of a private class works.

Expect: it compiles, and `grant` replies 10, on every target.

## Waits on

`fix-a-pointer-cell-to-a-public-class-is-refused-as-a-value` (Accepted, not landed, 2027-01-02): this is its follow-up, and its fix builds on that branch's. Started once it lands.
