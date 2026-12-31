# Catch as a call (2026-12-30)

**Status:** open design conversation. Nothing decided; nothing supersedes yet. Bears on notes/catch-2026-03-30.md (§8 scoping, §9 label references) and notes/hash-exceptions-2026-05-11.md (trailing `catch`, `throws`).

## The idea

A block is a function, so `{ … }()` is a call. A catch is a block called in a context: one where some of its tags have handlers. The handlers are the call's arguments:

```brevity
{ #break(x) }(#break(Type))
#break(Type) |> { #break(x) }
```

The block throws; the call catches. The pipe form follows from the pipe spreading its left side into the call's args.

## Why it fits

- **It is the other half of label references.** A function already takes a label as a parameter, `(a, i, #stop)`, given by `&#done` (catch-2026-03-30.md §9). A block's unbound tags are implicit label parameters, and a call binds them. Catching and passing a label become one mechanism.
- **The lifetime rules go away.** §9.4 forbids storing or sending `&#done` asynchronously because a reference can outlive its `catch`. A handler installed by the call is live for exactly the call.
- **`throws` gets a meaning in the type system.** A block's unhandled tags are part of its type; a call's handlers remove them. The call's result type is the join of the block's value and each handler's result, as `catch` joins today.
- **`over` and `reduce` exits are the case already built.** An exit through an `over` body (catch-exits-through-functions-2026-11-26.md) is the outer handler in effect inside a called function.

This is effect handlers (Koka-style: dynamic binding, checked statically).

## Open questions

1. **Spelling a handler.** In an argument, `#break(Type)` is a throw (hash-exceptions addendum 2) or a private call (`#twice(n)`), evaluated before the call. The handler needs a form that binds rather than invokes. One candidate, a named argument whose value is the handler:
   ```brevity
   { … }(#break: (x Integer) -> x)    \ recovery handler
   { … }(#break: Integer)             \ the payload is the result
   { … }(#done:)                      \ void label
   ```
2. **Lexical or dynamic.** `f = { #break(1) }` followed by `f(#break: Integer)` binds where `f` is called, not where it is written, against §8's lexical labels. Acceptable only if a block's throwable tags are in its inferred type, so an unhandled one either joins the caller's type or is a compile error.
3. **Matching.** Labels match by name; ordinary args by position or name. One rule for a call mixing them (`f(5, #stop:)`).
4. **Parsing.** Whether `{ … }` followed by `( … )` on the next line is a call, e.g. after an `if` branch.
5. **Wire.** Lowercase tags stay local; capitalized tags are types and may cross CAM (hash-exceptions addendum 2). Unchanged by this idea, but a handler for `#NotFound` is then a handler whose payload is a type.
6. **Sugar.** Whether `catch #found { … }` stays as an immediate call with an identity handler.
