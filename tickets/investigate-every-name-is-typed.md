---
created: 2026-12-08
commit: https://github.com/cambistry/brevity-lang/compare/main...t/investigate-every-name-is-typed
---
# Investigate: every name is typed

Direction in `notes/every-name-is-typed-2026-12-08.md`: every name has a static type, written,
its value's, its callers', or where its function is passed; `Anything` only written; nowhere
else, a compile error. "Unknown" is never a state a pass meets.

Investigate and report, no code:

- Where the compiler meets an untyped name today, and what each pass does with it (a skipped
  check, a `Value`, a missing `ty`, null): src/validate.js, src/call_types.js, src/type_infer.js,
  src/as_check.js, each target's codegen. Which fallbacks go when unknown can't happen.
- What refusing an untyped name breaks: count the tests and the board's code (`kanban/bv`) that
  compile today only with one, by kind (a param, a lambda's param, a bind, a destructure item).
- Callers typing a private function's params: what's there (`over`'s lambda param, call-site
  return typing) and what's missing, recursion included.
- The note's open questions, each with a recommendation: callers that disagree, a function no
  caller reaches, actor and function binds, recursion.

Out: the split into build tickets, which follows the report.

## Report (2026-12-08)

Method: the compiler instrumented (on this branch's worktree, not committed) to log every name
left untyped after inference, by kind, then the js project's tests (6308) and the board's (293)
compiled through it. Counts are test files holding the kind. Findings and recommendations are in
`notes/every-name-is-typed-2026-12-08.md` (this branch).

**What refusing an untyped name breaks**

| Kind | Test files | Board | Typed by |
|---|---|---|---|
| actor bind (`b = Box(1)`, a sub-service, a write's reply) | 97 | ~22 | its class, or `Actor` |
| function bind (`f = (x) -> …`, `&g`) | 63 | 1 | its signature |
| local function's untyped param (`apply = (n, f)`) | 19 | 0 | its callers |
| handler's untyped param (the parser's silent `Anything`) | 11 | 0 | written: no caller in the file |
| `sub` handler's param | 8 | 0 | the subscribed function's reply |
| destructure item: call on an actor or remote, local, call | 28 | 16 | the reply's slot |
| `over` / `reduce` lambda param | 6 | 3 | the element (inferred, not recorded) |

`List.map`, `List.filter` and the other List functions' lambda params are already typed.

**Callers of a local function with untyped params**: they agree on each param's type in 193
cases (17 files); "disagree" in 4 cases (2 files), both artifacts (an overload's clauses of
different arity; the mutation test); args of names my measure couldn't type in 12. Recursive: 2.

**Fallbacks that go when "unknown" can't happen**
- js `genTyBody` (src/codegen/javascript/expressions.js): one slot of unknown type drops the
  reply's whole `ty` (the `b.es` bug).
- rust `rustType` (src/codegen/rust/types.js): an unknown type is `Value`; `convertFromValue`
  gives `""`, `0.0`, `false` for a value not of the type unless `strictConvert`.
- validate: `checkAnnotationValue`, `checkAnnotationCovers`, the rebind check and `canJudgeEnc`
  skip a value of unknown type; `refuseUntypedBinds`'s exemptions (`isActor`, `known`,
  `callReplies`) become plain types.
- parser: an untyped handler param made `Anything` (`fromSlot`, src/parser.js).
- Not surveyed: erlang's codegen, which mirrors js's reply tagging.

**Recommendations** (the note's open questions)
- Callers that disagree: refuse, naming both calls; no code has such callers.
- A function no caller reaches: a handler's params are written; untyped is an error, not
  `Anything`.
- Actor and function binds: their class's type or `Actor`, and their signature, as static types.
- Recursion: outer callers type the params; its own calls are checked against them.

**Sequence for the build tickets** (each lands green on its own):
1. `inference-types-actor-and-anything-replies`: actor and function binds typed (160 of the
   files above).
2. A lambda's param from where it's passed: `over`, `reduce`, a `sub` handler's.
3. A destructure's items from the reply's slots, calls on actors and remotes included.
4. A local function's params from its callers; disagreeing callers refused.
5. A handler's untyped param is a compile error (the parser's `Anything` goes).
6. "No type" is an error everywhere, and the fallbacks above go.

## Decision (2026-12-08, the user)

- **A function defines its callers' interface,** not the reverse: a function's params are
  written, never typed by its callers. An untyped one is a compile error, a handler's and a local
  function's alike. The note's source (3), "its callers'", and its questions on disagreeing
  callers and recursion are superseded.
- **`Anything` is a type,** the union of every type, written, and stays: it's not "no type". A
  `ty` reports a value's real type, never `Anything`.
- **The sequence**, filed in Queued in this order:
  1. `inference-types-actor-and-anything-replies`
  2. `a-function-s-params-are-written` (the report's 4 and 5 as one)
  3. `a-lambda-s-param-takes-its-type-from-where-it-s-passed`
  4. `a-destructure-s-names-take-their-reply-slots-types`
  5. `no-type-is-a-compile-error-everywhere`
