---
created: 2026-12-31
branch: t/fix-a-text-or-element-reply-in-a-child-slot-hangs-the-page
---
# Fix: a `Text | Element` reply in a child slot hangs the page

Found while trying a proposed ticket page for the web board (2026-12-31): its `fieldOf` makes a front-matter
address into a link and leaves any other value as Text. On `main` (f21a10936).

Problem: when the reply is the `Element` arm, the page hangs. Its main thread doesn't return (a `page.evaluate`
times out at 30 s), and nothing is logged:

```brevity
use document
use :Element, :a, :span, :div = HTML
f = (v Text) : Text | Element -> if (Text.starts_with(v, "h")) <a href="#{v}">#{v}</a> else v
document.body().append!(<div id="done"><span>{ f("hi") }</span></div>)
```

It hangs the same way inside `over` (`{ over(["hi", "xi"]) (s Text) -> <span>{ f(s) }</span> }`). With `f("xi")`,
the Text arm, it renders `<span>xi</span>`. A reply typed `: Element` alone renders `<span><a href="hi">hi</a></span>`.

Expect: `<div id="done"><span><a href="hi">hi</a></span></div>`. A child slot takes a value of either arm,
whichever it is, and a value no arm takes fails with an error, never a hang.

Related: `fix-an-element-typed-reply-or-list-of-element-isn-t-taken-as-an-html-element` (a boot failure with a
message; this is a hang with none).
