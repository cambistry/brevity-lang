---
created: 2026-12-09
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
