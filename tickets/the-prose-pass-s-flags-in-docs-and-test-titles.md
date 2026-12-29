---
created: 2026-12-17
---
# Act on the prose pass's flags, in docs and test titles

From `documentation-prose-accuracy` (its review, 2026-12-17). That pass changed prose and
comments only; it flagged what it couldn't settle or wouldn't touch (test titles, tests that
look stale). This ticket acts on the flags, with the decisions below. The tests are definitive:
where prose and a test disagree, the prose changes. A test that checks nothing it claims is
fixed to check it, or removed with its claim.

## Decided (the user, 2026-12-17)

Expect: what each item states holds; a cited place that says otherwise changes to say it.

- **`TARGET.md` stays as it is:** a long-term reference point. No edit.
- **A cell's `$set` replies with the target's address when the request has an id**
  (`notes/writes-are-one-way-2026-12-07.md`; `$set.` never replies). `services/index.md:46-48`
  is right. `notes/opre-type-encoding-2026-11-21.md:94` ("`$set` doesn't reply") is superseded;
  any doc or comment saying so changes.
- **A remote actor is made with `Name(...)`.** `__tests__/cam/remote_instance.md` (its Tested
  Cases line "Multiple `*Name(...)` declarations…" and its LLM Rule "Use `*Name(...)` for remote
  actor construction") changes to `Name(...)`. `*Name(...)` is a cell holding a value
  (`types/index.md` as the prose pass left it). `cam/dependency_address.test.js:91`'s
  `t = Thing(a: 5)` is right.
- **`x *Float = 4.0` is correct:** a Float accepts an Integer or a Decimal (`x *Float = 4`,
  `Float(4)`, `Float(4.5)` all compile). `library/index.md:40` stands; the tests' `4.0e0` is
  also fine.

## Settled by earlier rulings and the tests (defaults, 2026-12-17)

Expect: the same.

- **`()` is the empty tuple,** a zero-length value holder, never "the unassignable type"
  (the user, 2026-12-16; `notes/overloads-are-tuples-2026-12-15.md`):
  `void_return.test.js:63,225`.
- **`end @tick.` is right** (`keywords/repeat_in_if.test.js:113`): a lineal closer is the
  binding's name as written (`docs/SYNTAX_CRIB.md`). No change.
- **`_` discards a positional or a named value:** `destructure/index.md:114` ("only for
  positional discard") changes, as `use div: _, ... = HTML` (`syntax/use.test.js:360`) shows.
- **`xml/index.md:21`:** "nested tags" says what's tested: host elements nest
  (`service_agnostic_template.test.js`); class tags are self-closing.
- **`services/index.md:23`:** the "Service Document Notation" section says it is the inline
  `as { … }` text; a published service document is JSON (`extract.md`).
- **`functions/subscribe.md:80`:** `Clock.every(seconds: 15)` is in no test; the example uses
  the tested subject that needs `sub...`, a Dir (`services/dir.fs.test.js:71`).
- **`core_types/text_methods.md` and `blob_methods.md`** should list the tested methods they leave
  out today
  (`split`, `lines`, `take`, `from`, `prepend`; `take`, `from`, `prepend`).

## Expect

- **No migration wording** (memory/compiler.md), including what the prose pass added:
  `\ … (again: once the no-space ->() form)` and `(again: once the tight ->() form)` in
  `functions/void_return.test.js:24,44` (the duplicate cases below: they go with them), and
  `classes/accessors.md`'s "Retired, each a parse error:".
- **Test titles that state forms the compiler refuses or that the test doesn't show,** each
  renamed to what it tests, e.g.:
  - `'-> (x as Integer) — single positional'` (`functions/return.test.js`)
  - `'subscribe@pub posted to Pub alias…'` (`keywords/subscribe.test.js:234`), and the
    `subscribe@<field>` comment at `functions/subscribe.test.js:223-226`
  - "bare *" (`services/dependency_injection.test.js:73,280,308`,
    `destructure/params.test.js:208-236,389`); "comma-separated dependencies compile" (`:63`,
    two `use` lines)
  - "shows ? Type" (`services/actor_interface.test.js:279,295`), "interface shows ?"
    (`services/extract.test.js:239,265`), "compresses to *Integer"
    (`services/interface.test.js:360-382`), "backtick address"
    (`services/actor_interface.test.js:397`, `services/interface.test.js:466-485`)
  - "dotted target", "$set to . ~name" (`cam_test/set.test.js:138`,
    `cam/protected_labels.test.js:29+`)
  - "closes with a lone `.`" (`functions/silent_dot.test.js:21`; it closes with `end Box`)
- **Tests that no longer check their claim:**
  - `functions/lineal_form.test.js:270-285`: its body holds a bare `n Integer`; test what the
    title says, or remove the case and its claim.
  - `functions/void_return.test.js:24,44`: `@delimTight` and `@linealTight` duplicate
    `@delimExplicit` and `@linealExplicit`; remove the duplicates.
  - `functions/overload.test.js:86`: the "sugared form" describe duplicates the basic form.
  - `cam/members_table.test.js:18,51`: the "a & cell" cases use `@ratio *Float`; find what they
    were meant to show (a cell `$set` can't reach) and write that, or drop them.
  - `destructure/params.test.js:375`: the commented-out `class roundtrip` stub goes.
- **Claims with no test behind them** (listed in `documentation-prose-accuracy`'s flags:
  `accessors.md:71-73`, `file_params.test.js:20-21`, `silent.md:84`,
  `void_return.test.js:165-166`, `file_class_grammar.test.js:15-16`,
  `keyword_names.test.js:198`, `operators/index.md:118`, `self/self_return.test.js:3`,
  `integer.test.js:72`, `list_methods.test.js:132`, `core_types/index.md`'s Live Text line,
  `opre/README.md`'s "A List arrives as its cells", `docs/self-sends-implementation.md`'s
  `_lambda_0`): each gets a test where it's a rule, or the claim goes.
- `cam/remote_instance.md` should list its tested "a reply nobody is waiting for is ignored" case.

## Not here

The compiler bugs the pass found are their own tickets:
`a-params-document-writes-an-optional-param-as-question-mark`,
`a-function-header-with-no-arrow-takes-the-next-lines-as-its-body`,
`a-bare-method-on-a-text-local-and-prepend-in-an-expression-give-internal-errors`.
