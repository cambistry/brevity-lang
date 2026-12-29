---
created: 2026-12-19
---
# Decide: whether a file actor whose body failed exists afterwards

Follow-up of `a-file-actor-whose-body-fails-takes-down-the-js-host`.

Today (since that ticket): a file actor whose body fails is failed for the rest of the host's run:
every request to it, held for its body or sent later, is answered its op's `error` (opre/host.mjs,
`ended` and `refuseFailed`), on every target.

Decide (the question its decision left open): is the actor made again by a later message (its body
run once more, say after the file it read was fixed), or refused for good, as now? And if made
again, by which message: the next request, or only an explicit `use!`.

Expect: not decided. Once the user decides, that behaviour on every target, with an opre test beside
`__tests__/opre/body_fails/`.
