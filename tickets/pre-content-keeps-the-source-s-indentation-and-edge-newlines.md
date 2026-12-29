---
title: "`<pre>` content keeps the source's indentation and its edge newlines"
status: inbox
created: 2026-12-27
---
# Fix: `<pre>` content keeps the source's indentation and its edge newlines

Probed in WebKit on `main` (b4f30c804), a page compiled in the browser.

Problem: whitespace inside a template's `<pre>` is kept exactly as written, which is right for the
characters between the lines, but three things differ from what an author of HTML would expect:

```brevity
make! = () -> {
  if (true) {
    a = <pre id="a">
      first
        second
    </pre>
    body.append!(a)
  }
}
c = <pre id="c">
x</pre>
```

| Case | Text the element holds today | Rendered |
|---|---|---|
| `a`, in an indented block | `"\n      first\n        second\n    "` | shifted right by the block's 6 spaces; a blank first line, an indented last one |
| `c`, a newline after `<pre>` | `"\nx"` | 30px high: a blank first line |
| `c` in plain HTML, `<pre>\nx</pre>`: what's expected | `"x"` | 15px |

1. **The enclosing code's indentation is content.** A `<pre>` written inside a function or a
   block carries the block's indentation on every line. Fenced text settles the same thing by its
   closing fence's column as the baseline (notes/comments-and-fenced-text-2026-12-02.md);
   templates have no such rule.
2. **The newline after `<pre>` is kept.** The HTML parser drops it; an element built in the DOM
   keeps it, so `<pre>` with its text on the next line shows a blank first line.
3. **The newline and indentation before `</pre>`** are kept, a trailing line of spaces.

In a `<div>` the same whitespace collapses as it renders, so only whitespace-preserving content
shows it (`<pre>`, `white-space: pre` in CSS, `<textarea>`).

Expect: what an author of HTML would expect; the rule isn't decided. A candidate for 1: the closing
tag's column is the baseline, as a fence's is.

Decide: whether the rule is `<pre>`'s or all template text's (indentation is content in a template
generally).
