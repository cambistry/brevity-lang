---
created: 2026-12-01
commit: https://github.com/cambistry/brevity-lang/commit/b90122112cbd6bc449702551b47cd1eeb2f8e875
---
# Fix: a closure's reply goes out without `ty`

From `find-op-and-re-that-travel-without-ty`; rule in notes/untyped-messages-are-suspect-2026-11-27.md.
A reply from a closure or lambda handler (`from: ':@0'`, `:lam:g`, `:~Box:1:make:@0`) carries no
`ty`, though its body's type is known. 29 expected outputs record it:
`functions/closure_address.test.js:47` (`f = { content }`, `content *Text`; its header says `ty` isn't
asserted), `functions/closure_subscribe_interop.test.js:92,132,150` (`{ a + b }` over `*Integer`),
`functions/lambda_value.test.js:35` (`(k Integer) -> k + 1`), `xml/class_reactive_hole.test.js:46,60`.

Want: a closure's reply carries its type on js, erlang and rust, and the tests assert it.
