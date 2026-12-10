---
created: 2026-12-09
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-list-destructure-of-a-call-s-reply-or-in-a-recursive-function-or-a-lambda-is-wrong
---
# A list destructure of a call's reply, in a recursive function, or in a lambda is wrong

Follow-up of `rust-s-unknown-type-is-value-goes`, from its review. Each in a script of its own,
run on its branch merged onto `main` 8c72a8bb. Each is wrong on `main` too with the head typed
(`[h Integer, ...t] = …`, replying `h`); that branch lets the untyped form reach it.

```brevity
nums = () -> { return [4, 5] }
Box = *{
  @xs *List[Integer] = [4, 5]
  @get = { @xs }
}
b = Box()
@fromCall = {
  [h, ...t] = nums()
  return h, t
}
@instanceReply = {
  [h, ...t] = b.get()
  return h, t
}
sum = (xs List[Integer]) : Integer -> {
  if List.size(xs) == 0 { return 0 }
  [h, ...t] = xs
  return h + sum(t)
}
@recursive = { return sum([4, 5, 6]) }
@inLambda = {
  xs List[Integer] = [4, 5]
  f = () -> {
    [h, ...t] = xs
    return h
  }
  return f()
}
```

| | wanted | js | erlang | rust |
|---|---|---|---|---|
| `fromCall` | `4, [5]` | `undefined, []` | `ex: { go: 'error' }` | ok (typed head; untyped ok too) |
| `instanceReply` | `4, [5]` | `undefined, []` | `ex: { go: 'error' }` | `ex: { go: 'as Integer: got List' }` |
| `recursive` | `15` | ok | `ex: { go: 'error' }` | `ex: { go: 'error' }` |
| `inLambda` | `4` | ok | ok | cargo: no method `as_array` on `BigInt` |

`xs List[Integer] = nums()` then `[h, ...t] = xs` replies right on all three.

`inLambda` on rust: check it first with
`fix-erlang-a-lambda-local-s-braced-reply-of-a-captured-name-is-an-internal-error` landed, which
reads a capture back as its type.

Refused on every target, on both trees:

```brevity
term Entry(key: Text, time: Integer)
@go = {
  es List[Entry] = [Entry(key: "a", time: 1)]
  [h, ...t] = es
  return h.key          \ "A reply's value has no type: nothing gives one"
}
```

Refused on rust only ("rust: a 'ListDestructure' in a function called inline has no generation"):

```brevity
@go = {
  f = (xs List[Integer]) -> {
    [h, ...t] = xs
    return h
  }
  return f([4, 5])
}
```

Also: a list destructure of a rest param (`@f = (...args) -> { [h, ...t] = args … }`) is refused
with "'h' needs a type: nothing gives the List's elements one", of a value that is a Tuple. The
refusal stands; the message should say what `args` is.

Want: each replies as wanted on every target. Tests: runtime, every target.

## Done

On `t/a-list-destructure-of-a-call-s-reply-or-in-a-recursive-function-or-a-lambda-is-wrong`.

- A destructure of a call (`[h, ...t] = nums()`, `= b.get()`) is lowered to a bind of the call's
  List, then the destructure of that (`lowerListDestructureCalls`, src/validate.js, after
  `refuseUntypedBinds` types the items): each target reads a call's reply into a typed bind
  already. js had taken the packed reply apart (`undefined, []`), erlang the reply tuple.
- A destructure past a guard moves into the guard's else, as a bind does (`canMove`,
  src/branch_order.js): erlang and rust ran it before the guard, on the empty List too
  (`recursive`). In a branch its items are typed (`bindLocalType` takes a List's destructure; js
  block, erlang branch env), erlang names them by the branch's SSA index, and rust's branch
  generates it.
- A required field of a value of a declared type a destructure gave is typed: `h.key` as a reply
  (`valueTypeOf`), `h.time + 1` (`markFieldTypes`' scope takes a List destructure's items).
- rust: a function whose body is more than binds and its reply is called, not inlined
  (`inlineLocalCall`): inlining refused a destructure in it (`inlined`, a lambda past a guard).
- A destructure of a rest param stays refused, saying what it is: "'h' needs a type: 'args' is its
  function's args, a tuple, not a List" (the `core_types/list.test.js` case updated).
- Tests: `destructure/list_sources.test.js`, one script, every target: the ticket's six, plus a
  call's reply in a branch, a param past a guard (empty and not), a call's List taken whole.

### Probed

Runtime on js, erlang and rust, `main` (edd1ede8) beside the branch. ok = replies as wanted.

| Shape | `main` js | `main` erlang | `main` rust | Branch |
|---|---|---|---|---|
| `fromCall` `[h, ...t] = nums()` | `undefined, []` | error | ok | ok, all |
| `instanceReply` `= b.get()` | `undefined, []` | error | `as Integer: got List` | ok, all |
| `recursive`, past a guard | ok | error | error | ok, all |
| `inLambda`, a capture | ok | ok | ok | ok, all |
| `entry`, `return h.key` | refused | refused | refused | ok, all |
| `inlined`, a lambda's param | ok | ok | refused | ok, all |
| a handler's param past a guard | ok | ok | ok | ok, all |
| a class's function, past a guard | ok | ok | ok | ok, all |
| a lambda, past a guard | ok | ok | refused (inline) | ok, all |
| a call's, in an `if` branch | internal: no type | internal: no type | ok | ok, all |
| a function past a guard, of a call | error | error | ok | ok, all |
| of a call with a named arg | ok | error | ok | ok, all |
| `[x, y] = nums()`, no rest | error | error | ok | ok, all |
| in a lambda, of `b.get()` | ok | error | ok | ok, all |
| `h.time + 1`, an Entry's field | refused | refused | refused | ok, all |
| `k = h.key`, untyped bind | refused | refused | refused | ok, all |
| of a rest param | refused | refused | refused | refused, naming `args` |
| the js project | 7265 pass | | | 7270 pass |

Not probed: a destructure of a call at file level (outside a handler); of a call replying a
value that isn't a List (refused by the items' typing, as before).
