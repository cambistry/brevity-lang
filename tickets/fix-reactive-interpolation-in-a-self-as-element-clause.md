---
created: 2026-11-26
---
# Fix: reactive interpolation in a `self as` element clause fails with an internal error

```brevity
use HTML::div
TextDiv = (initial Text) *{
  text *Text = initial
  self as HTML::div = -> <div>{{ text }}</div>
}
@go = -> 1
```

Problem: with the HTML document in `remotes`, this fails on js, browser, rust and erlang with "Unexpected DomConstructor child: interp", which is an internal codegen error. With `{ text }` instead, it compiles (as literal text).

Expected: `{{ text }}` inside a `self as` clause's element is a reactive hole, as it is in element content elsewhere.

Found in `retire-constructor-return-as-findings`.

## Decision

(b), the leaning when it was parked: the hole is fixed on every target; an element's value
being its address is `an-element-s-value-is-its-address-on-every-target`.

## Found

Two gaps, not one.

1. `synthesizeTemplateClosures` and `liftReactiveElements` (`src/extract_passes.js`) never
   walked `asClauses`, hence the internal error. Both walk them.
2. A reactive hole in any element a class instance makes (its function's or its projection's)
   was `#<:@0>`, the file actor's closure: the div rendered empty. The hole names the instance,
   `#<:~Box:1:@0>`, publishing it as it's first needed. On erlang and rust the hole is relative
   (`#<:@0>`) and the send's lift puts it under the instance's address.
