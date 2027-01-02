---
created: 2026-12-22
blocked: design
---
# An actor literal should read a body's cell live

Follow-up of `an-actor-literal-after-an-arrow-in-a-local-function-an-arg-a-return-or-an-if-doesn-t-parse` (decision 4, `notes/an-actor-literal-is-a-value-anywhere-2026-12-22.md`).

```brevity
F = (n Integer) -> {
  c *Integer = n
  a = *{ @get = { c } }
  c <- 99
  return a
}
@go = { F(5).get() }    \ expect 99
```

Today: that branch refuses it: "An actor literal reading a cell of the function it's written in
('c') isn't built" (`classes/actor_literal_value.test.js`). A literal's captures are its class's
constructor params, passed by value (`src/actor_literals.js`).

## Expect

- `go` replies 99; a write to `c` from inside the actor is a write, and is seen by the function
  (and a lambda of it) after; a runtime test on every target.
- **Decide (central design, asked before building):** the cell outlives the call and is read from
  another actor (another process on erlang). How it's addressed (beside
  `notes/addresses-are-rooted-at-the-file-2026-12-19.md`) is the question.

## Blocked

Design (2027-01-02). The ticket's Expect holds the question: the cell outlives its call and is read from another actor (on erlang, another process). How is it addressed, beside `notes/addresses-are-rooted-at-the-file-2026-12-19.md`? Its origin, `an-actor-literal-after-an-arrow-in-a-local-function-an-arg-a-return-or-an-if-doesn-t-parse`, is parked on design too.
