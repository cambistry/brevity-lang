---
created: 2026-12-13
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-lambda-replying-a-named-arg-call-s-reply-gives-a-cons-list-on-js-and-rust
---
# A lambda replying a named-arg call's reply gives a cons List on js and rust

A lambda in a `List.map` whose last line is a local bound to a call with a named arg replies,
on js and rust, each element as a cons cell (`{ head: '2026-12-07', tail: [] }`) typed
`List[List[Text]]`; erlang replies `['2026-12-07']`, typed `List[Text]`. Found while working
`the-bv-board-builds-and-runs-on-rust`.

```brevity
term Meta(created: Text | null)
shown = (created: Text) -> created
@named = (cs List[Text]) -> {
  List.map(cs) (c Text) -> {
    m Meta = Meta(created: c)
    r Text = shown(created: m.created ?? "")
    r
  }
}
```

`{ op: [['2026-12-07'], 'named'], ty: [['%t', 'List', ['Text']]] }`.

## Want

`['2026-12-07']`, typed `List[Text]`, on every target, with a test on every target.

## Rechecked 2026-12-15

Fixed on `main` (7be6f761): its repro gives the wanted result on js, erlang and rust. No test in the suite covers it. No map lambda ends in a local bound to a named-arg call. Wants: one, replying `'2026-12-07'`, and two elements replying `['a', 'b']`.

What remains is test-only. `run-the-reply-shape-report-s-programs-in-the-suite` would cover most of it.

## Done

On `t/a-lambda-replying-a-named-arg-call-s-reply-gives-a-cons-list-on-js-and-rust`, test only:
the fix is on `main` (Rechecked 2026-12-15).

- `functions/map_lambda_named_arg_call.test.js`, "a map's lambda ending in a local bound to a
  named-arg call": the ticket's script, one element (`'2026-12-07'`, a List of one, `ty: ['%t',
  'List', 'Text']`) and two (`['a', 'b']`); js, erlang, rust, browser.

### Probed

| Shape | `main` (e3078268) | branch |
|---|---|---|
| the ticket's map, one element | `'2026-12-07'`, `List[Text]`, all | the same, now tested |
| two elements | `['a', 'b']`, all | the same, now tested |
