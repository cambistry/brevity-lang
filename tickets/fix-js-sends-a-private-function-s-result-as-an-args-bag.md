---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/937feb99345df01b879018bccfb95f911564b86e
---
# Fix: js sends a private function's result as an args bag

Found in `an-app-s-root-should-run-as-an-actor`. Probed on js only.

    use Log = "/log" as { note. (Text) => . }
    #shout = (t Text) -> "#{t}!"
    @go. = { Log.note(#shout("up"))... }

posts

    { op: [[{ positional: ['up!'], named: {}, positional_types: null, named_types: null }], 'note.'], ty: [[null]], … }

where `op: [['up!'], 'note.'], ty: [['Text']]` is wanted. The same call bound first
(`t Text = #shout("up")`, then `Log.note(t)...`) is right inside a function.

Done when: a private function's result as a send's arg goes out as its value, typed, on every
target (a test), and the full suite is green.
