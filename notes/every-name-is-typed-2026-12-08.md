# Every name is typed — 2026-12-08

Extends `untyped-binds-take-their-value-s-type-2026-12-02.md`, which refuses a data bind nothing
types, to every name. Revisits `generic-function-args-2026-11-03.md`'s "generic-by-default"
private params: their callers type them.

## The problem

An untyped name is a state every pass meets and each settles its own way: skip the check, emit a
`Value`, omit the `ty`, give null. Leaks found on 2026-12-07/08 were each one such default:

- `ns = Lists.statuses` (the board) gave null elements until typed.
- A dependency's function replying a call has no inferred reply, so `to = Tickets.slug_of(…)`
  was refused (`a-dependency-s-function-replying-a-call-has-no-inferred-reply`).
- Rust's inliners fell back to `Value::Null` for a body they didn't know.
- `b.es`, an instance's public cell, replied with no `ty`, and was a `Value` on rust where a
  `BigInt` was meant.
- The rebind check skips a name whose first type is unknown; a destructure's untyped items
  skip the typed-item check.

Fixing each closes one path; the next leak has the same shape elsewhere.

## Direction

Every name has a static type, from one of:

1. **Written** on the name.
2. **Its value's**, for a bind (the 2026-12-02 rule). A destructure is a bind like any other:
   each name takes its slot's type (the user, 2026-12-08).
3. **Its callers'**, for a private function's param. Every call is in the file, so the param
   takes what they pass. This is type inference, not an untyped param.
4. **Where its function is passed**, for a lambda's param: one caller. `over` already does it
   (`src/type_infer.js`); `List.filter`, `List.map` and any param of function type alike.
5. **`Anything`, written.** The only way a name holds any value.

Where none gives a type, it's a compile error at that name. "Unknown" is never a state a pass
meets, so the passes drop their fallbacks, and rust's `Value` locals are the `Anything`s.

A rebind keeps its name's type; a value of another type needs a new name
(`a-rebind-of-another-type-compiles`, the user, 2026-12-08).

## Evidence

The bv board: 441 params, 33 untyped, every one an inline lambda passed straight to
`List.filter`, `List.map` or `over`, typed by its collection under (4). No named function has an
untyped param. Generic named functions (`apply = (n, f)`) appear only in tests of the feature
(`__tests__/functions/higher_order.test.js`), and their callers type them under (3).

## Not affected

Generics proper, a signature relating its reply to its args across files (`first(xs List of T)
-> T`, `verify(Signed of T) -> T`), need declared type params. Untyped params never gave them;
they stay a separate question (`generic-function-args-2026-11-03.md`).

## Open questions

- **Callers that disagree.** `max(1, 2)` and `max(1.5, 2.5)` in one file. Leaning: each call
  typed on its own, its reply what its args give (as the 2026-11-03 note argues). Alternatives:
  refuse, or the param takes the union.
- **A function no caller in the file reaches**: public, a service entry, or unused. Its params
  are written; or, unused, it's refused as an unused value already is.
- **Actor and function binds**, kept untyped on purpose today: an instance has its class's type
  (`:~Box`), a function its signature. Whether they take them as their static type.
- **Recursion**: a function's callers include itself; its params' types are a fixed point.
