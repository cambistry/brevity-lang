---
created: 2026-12-18
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-rebind-of-another-type-is-refused-everywhere
---
# Fix: a rebind of another type should be refused everywhere

Expect: the user (2026-12-18, reviewing `a-rebound-actor-name-is-an-internal-error`): a rebind cannot
change type, and that is enforced universally (notes/every-name-is-typed-2026-12-08.md: "A rebind
keeps its name's type; a value of another type needs a new name").

`main` (2bfac507) rightly refuses it for values: Integer to Text, to Decimal, a tuple's shape, a
destructure's slot, a param, in a body, a lambda, a class's function, a private function
("Cannot bind 'x' to a value that is Text: a rebind keeps the name's type, Integer. Bind a new
name").

Problem: these compile on js, erlang and rust, each a change of type:

```brevity
term P(Integer)
term Q(Integer)
f = (x Integer) -> x
g = (x Text) -> x
@terms = {
  p = P(1)
  p = Q(2)
  return p
}
@termTyped = {
  p P = P(1)
  p = Q(2)
  return p
}
@termToValue = {
  p P = P(1)
  p = (1)
  return p
}
@lists = {
  xs = [1]
  xs = ["a"]
  return xs
}
@functions = {
  k = &f
  k = &g
  return 1
}
```

And an actor name changing class (`c = Counter(3)`, then `c = Other(4)`): an internal error on
`main`; the actor case is `a-rebound-actor-name-is-an-internal-error`'s (sent back to refuse it).

Problem, also seen: a file-level name bound twice (`xs = [1]`, later `xs = ["a"]`) is
"internal: 'xs' was bound with no type".

## Expect

- One check, wherever a name is bound again: its value's type is the name's type (a member of
  it, where the name's type is a union or nullable), else refused in the words above. Every
  kind: terms, Lists by element, functions by signature (superseded 2026-12-19, below: a name
  bound to a function is never bound again), actors by class, tuples by shape.
- Compile-error tests for each kind above, one source per case; a same-type rebind of each
  still compiling and replying, every target.
- At file level, as in a body (a file is an actor scope, the user 2026-12-18): a same-type
  rebind works (`xs = [1]`, later `xs = [2]`; a handler sees `[2]`), and only a change of type
  (`xs = ["a"]`) is refused by that check, not an internal error.

## Note from review (2026-12-18, `a-rebound-actor-name-is-an-internal-error`)

- "A member of it" covers a subclass: an instance of a subclass is a value of its parent class's
  type (`c Counter = Counter(3)`, then `c = Sub(4, 5)`, is a same-type rebind); a parent's instance
  isn't a subclass's.
- Problem: a value rebound to an actor compiles on `main` and on that branch, every target:
  `c = 5`, then `c = Counter(3)`. One of this ticket's cases, to be refused.
- A file-level actor rebind (`c = Counter(3)`, then `c = Counter(4)`) is still the internal error
  after that branch; expect it to work, a same-type rebind.

## Done

`checkRebinds` (src/validate.js), after the late name binds: every `Assign`/`TypedAssign` of a name
bound before (it carries `binding`, a first bind `declares`) has its value's typed-tree type judged
against the binding's by `assignable`, with the classes for subclasses, in the existing words
("Cannot bind 'x' to a value that is T: a rebind keeps the name's type, U. Bind a new name"). A
clause added to an overload (`f << …`, its value `overloadMode`) isn't a rebind. The body's
older check (`bindName`) judged only what `canJudgeEnc` takes (scalars, classes) and threw
"internal: … bound with no type" for a first bind it couldn't type (an actor's construction); it
now leaves that name to `checkRebinds`. Its messages for a call's reply ("it can return …")
stand.

Tests: `__tests__/operators/assignment.test.js`: compile errors for a term (bare and after a
typed bind), a value for a term, a List by element, a function by profile, an actor by class, a
value then an actor, a parent's instance for a subclass's; a subclass's instance for its parent's
compiling; "a rebind of the same type", a runtime test on every target (a term, a List, a
function, an actor), `[2, 3, 10, 4]`.

**At file level** the change of type isn't refused yet: a file's cell is typed wider than its
value (`xs = [1]` gives the cell `List[Anything]`), so the check passes it. That's
`a-value-bound-again-at-file-level-is-an-internal-error`'s (next in Queued): it types a file-level
rebind by inference and checks it, and its "internal: bound with no type" is gone with this
branch already (`xs = [1]`, `xs = [2]` compiles). The actor case overlaps
`a-rebound-actor-name-is-an-internal-error` (in Review): whichever lands second settles the merge.

### Probed

js / erlang / rust compile, `main` (a87d98fb) beside the branch; validation is shared.

| Shape, in a handler's body | `main` | branch |
|---|---|---|
| `p = P(1)`, `p = Q(2)`; and after `p P = P(1)` | compiles | refused |
| `p P = P(1)`, `p = (1)` | compiles | refused |
| `xs = [1]`, `xs = ["a"]` | compiles | refused |
| `k = &f`, `k = &g`, profiles differ | compiles | refused |
| `c = Counter(3)`, `c = Other(4)` | internal error | refused |
| `c = 5`, `c = Counter(3)` | compiles | refused |
| `c = Counter(3)`, `c = Counter(4)` | internal error | compiles, `c.get()` replies 4 (test) |
| `c Counter = Counter(3)`, `c = Sub(4, 5)` | compiles | compiles |
| `c = Sub(4, 5)`, `c = Counter(3)` | compiles | refused |
| `f (Integer) -> (Text) = ()`, `f << …` (clause_lists tests) | compiles | compiles |
| the existing scalar, tuple and destructure refusals | refused | same messages |
| file level `xs = [1]`, `xs = ["a"]` | internal error | compiles: the next ticket's |

## Sent back from review (2026-12-19)

**Decided (the user, 2026-12-19): a name bound to a function is never bound again**
(`a-function-bound-again-in-a-body-compiles`). The "functions by signature" kind leaves this
ticket: `k = &f`, `k = &g` is that ticket's refusal, and the tests here of a function's rebind go.

In a body every other kind is refused by type and subclasses are taken (`c = Counter(3)`, then
`c = Sub(6, 5)`: 6, js, erlang, rust). It subsumes `a-rebound-actor-name-is-an-internal-error`'s
`bindName` change (accepted, not yet landed): the second to land takes this side of the conflict
and keeps that one's tests.

**Problem: at file level, every change of type compiles** (`main`: an internal error); it should be
refused, as the file-level clause under Expect says:

```brevity
xs = [1]
@f = { return xs }
xs = ["a"]
```

| | `main` | branch |
|---|---|---|
| js | internal: 'xs' was bound with no type | compiles; replies `"a"` typed `List[Text]` |
| erlang | the same | doesn't build (`variable 'V_C'` unsafe in 'case') |

Term `P` to `Q`, an actor's class, a value to an actor compile the same. With
`a-value-bound-again-at-file-level-is-an-internal-error` applied, only scalars are refused.

### Before readying again

1. The function kind dropped here (the decision above): its tests removed or moved to
   `a-function-bound-again-in-a-body-compiles`'s.
2. At file level, a change of type refused for every kind (a term, a List by element, an actor's
   class, a value to an actor), with a compile-error test each; a same-type rebind still replies.
3. Landing order with `a-value-bound-again-at-file-level-is-an-internal-error` and
   `a-split-declaration-skips-its-type-and-order-checks`: rebased onto whichever lands first.

## Folded in: `a-file-level-name-bound-to-a-list-is-typed-list-of-anything` (2026-12-29)

The file-level List is one of the kinds step 2 of the last review asks for. Kept from it:

- The cause: the file's cell for `xs = [1]` is declared `List[Anything]` (the parser's
  `stateVarDecls`, and the typed tree's binding), wider than its value.
- Expect: a file-level bind with no type written is typed by its value, a List by its element.

## Closed (2026-12-29)

Merged into `a-name-can-be-bound-to-something-else-after-it-s-bound`. Its branch `t/a-rebind-of-another-type-is-refused-everywhere` is kept until
that ticket lands: don't delete it.
