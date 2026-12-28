---
created: 2026-12-28
---
# A Tuple bound to a union name is refused only as it runs

From `the-lowered-tree-carries-each-dynamic-arg-s-and-untagged-reply-s-wire-tag` (2026-12-28).

```brevity
@body = (c Boolean) -> {
  x Integer | Text = if (c) (2, k: "c") else "s"
  return x
}
```

It compiles. Given `true`, every target refuses at the `as` check, js and erlang with
"as Integer | Text: got a tuple", rust with "… got List". A name can't be typed by a tuple shape,
so no union holds a Tuple: a Tuple's type is known here, and the bind could be refused at compile
time. Until then, rust's refusal names it as the others do.
