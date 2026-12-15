# A condition takes a Boolean or a presence test, never a `Boolean?` — 2026-12-15

Decided with the user, not implemented (ticket `a-condition-refuses-a-nullable-boolean`).
Supersedes, in `nullable-reads-2026-12-04.md`, "Not judged" for a condition and an `and`/`or`
operand: a `T?` there takes a null as it is except when `T` is Boolean. A comparison operand and a
lookup's needle stay not judged.

## The rule

A condition is any place a truth value is taken: `if (c)`, `if c { … }`, `repeat while c { … }`,
and the operands of `and`, `or` and `not`. What it takes depends on the value's type:

| Value's type | In a condition |
|---|---|
| `Boolean` | its truth |
| `T?`, `T` not Boolean (`Text?`, `Box?`, `Integer?`, a term, a List) | a presence test: present is true, `null` false; narrows a name to `T` |
| `Boolean?` (`Boolean \| null`) | compile error: say which is meant |
| any other non-Boolean (`Integer`, `Text`, `Boolean \| Text`) | compile error, as before |

`and`, `or` and `not` always give a `Boolean`; they never pass an operand's value through. A
default value is `??`'s: `name = t ?? "anon"`.

A `T?` operand is narrowed where the operator has seen it: present on the right of an `and`
(`b and b.who() == "x"`), absent on the right of an `or`, as after `not b`.

## A `Boolean?`, resolved

```brevity
flags List[Boolean] = [true, false]
f = List.at(flags, i)            \ f Boolean?

if (f) { … }                     \ error: 'f' may be null or false: write 'f == true', 'f ?? false' or 'f != null'
if (f == true) { … }             \ true only: a missing flag is off
if (f ?? false) { … }            \ the same, its default named
if (f != null) { … }             \ present: f is a Boolean inside
```

The error names the three ways out. It's a real form misused, so the specific message stands
(memory/compiler.md: no detectors only for non-forms).

The check reads each operand's `ty`, so a value written in place and one bound to a name first
are judged alike: `if s != "" and List.at(own, i)` and `mine = List.at(own, i)`, then
`if s != "" and mine`, are both refused.

Where a `Boolean?` arises: a read that can miss on a `List[Boolean]` (`List.at`, `List.first`,
`List.last`, `List.find`, `xs[i]`), a nullable Boolean cell, field or param
(`(verbose Boolean? = null)`; `(verbose Boolean = false)` needs no resolving), a reply typed
`Boolean?`, an `if` with no `else` of a Boolean. A bounds check (`i >= 0 and List.at(xs, i)`)
doesn't narrow `List.at`'s reply: the type knows no index range.

## Why

- **`null` and `false` mean different things only for a Boolean.** For any other `T?`, `if (v)`
  can only mean "present", and it's the null guard the language narrows by. For a `Boolean?`, a
  `false` is present but not true, so `if (v)` has two readings; a missing List element read as
  "off" hides an index out of range.
- **Code that compiles means what a reader from either family expects.** From Ruby, Lua, Crystal
  or js, `if (user)` is the presence test they know; `if (flag)` is refused rather than read one
  way silently. From Kotlin, Swift, C# or Dart, their forms compile as written (`flag == true`,
  `flag ?? false`, `x != null`). The one surprise is a compile error naming the fix.
- **It's the Crystal reading** (a typed presence test that narrows), with the one case Crystal
  leaves ambiguous refused, the case Kotlin and C# answer with `== true` and typescript-eslint's
  `strict-boolean-expressions` refuses by default (`allowNullableBoolean`). No language found takes
  exactly this as its rule. Brevity has no falsy Text or Integer, so `Text?` and `Integer?` have
  only the one reading and need no such refusal.
- **No runtime cost:** a compile-time check; a presence test runs as before on every target.

## Open

- **`Anything` in a condition.** It may hold a Boolean or a null. Either it keeps the runtime
  reading (`null` and `false` both fail), or it's refused until narrowed (`as Boolean`,
  `!= null`).
- **`not f` of a `Boolean?`.** `not t` of another `T?` is an absence test; for a `Boolean?` it has
  the same two readings, so it's refused too: `f != true`, `f == false` or `f == null`.
