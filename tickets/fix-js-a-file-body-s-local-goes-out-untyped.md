---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/15ca482cd090af8088615a51c98ecfd4f9ab83f5
---
# Fix: js sends a file body's local untyped

Found in `an-app-s-root-should-run-as-an-actor`. Probed on js only.

    use Log = "/log" as { note. (Text) => . }
    t Text = "up!"
    Log.note(t)...

At file level this posts `ty: [[null]]`; inside a function the same lines post
`ty: [['Text']]`. A file's body is how an actor sets itself up
(notes/a-file-actor-exists-from-its-first-message-2026-12-02.md), so its sends should be typed
as a function's are.

Done when: a local's type goes with it in a file body's send on every target (a test), and the
full suite is green.
