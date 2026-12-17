---
created: 2026-12-17
commit: https://github.com/cambistry/brevity-lang/commit/40faedffc19dca6ab2ee9180c87b5480fe2a423b
---
# Documentation prose accuracy

A pass over all the documentation, the md docs (top-level and each `__tests__` directory's) and the comments in test files, checking the prose is accurate: what it says the language, compiler, runtimes and Plover protocol do matches what the tests show. No substantial restructuring: correct sentences, examples and claims in place.

Follows `correct-code-documentation`, which brought the syntax up to date. The tests are definitive; where prose and a test disagree, the prose changes, and a test that looks wrong is flagged or filed rather than changed.

Includes `docs/self-sends-implementation.md` (old `#selfSend` signature, `fr: "__self"`).

No jest runs: snippets are checked by compiling them outside the suite.

## Done

Prose corrected in place across 91 files (md docs, top-level docs, comments in test files; in test files only comments changed, checked line by line). No tests run: no test code changed.

## Flags (not acted on)

### classes
- `__tests__/cam/remote_instance.md:46` (outside my scope): its rule "Use `*Name(...)` for remote actor construction" conflicts with the DI tests, which use `Name(...)`. I also have an unchecked suspicion that `*Name(...)` now means a pointer cell (`pointer_cells.test.js`, `c = *T(3)`). Whoever owns that file should decide.
- `accessors.md:71-73`: no test covers the retired-forms claim (`(name) Type`, etc.). I confirmed by hand that each form fails to parse, but no test pins this.
- `file_params.test.js:20-21`: "the binding name is dropped in the `params` manifest output" has no test in this file. I left it unverified.
- `extension_doc.test.js:6-7`: the header describes the doc as text (`~h (…) -> (…)`, `~count *Integer`, `&` for one that isn't `*`). The tests only show JSON (`'~count': [{ re: ['Integer'], writes: false }]`), and I couldn't find the `&` case in them. I left it in place.
- `lexical_scope.test.js:16-17` and `:1105-1106`: "private cells outside a function body don't parse yet" is still true. `#c *Integer = 1` gives "Expected '=' after private function '#c'". No change made; just confirming.
- No test looked stale to me. The `subclasses.test.js` case "a chain of names whose head is not a class…" runs and matches the current compiler.

### functions
- `subscribe.md:80`: `Clock.every(seconds: 15)` appears nowhere in src, tests or docs. The only tested subject that needs `sub...` is a Dir (`services/dir.fs.test.js:71`). Should I swap the example?
- `silent.md:84`: "a trailing `.` in a named function body" is listed under "The tests reject these shapes", but no test covers it. The compiler does reject it, with a plain parse error.
- `silent_dot.test.js:21`: the test name says a lineal class "closes with a lone `.`", but the code closes it with `end Box`.
- `lineal_form.test.js:270-285`: the test about a single `=` with a typed param, and its comment, describe a delimiter form that no longer exists. The body just holds a bare `n Integer` statement, so it no longer checks what it claims.
- `void_return.test.js:24,44`: `@delimTight` and `@linealTight` are now identical to `@delimExplicit` and `@linealExplicit`; the old spacing variant is gone.
- `void_return.test.js:63,225`: the comments call `()` "the unassignable type", but `void_return.test.js:281` and `clause_lists.test.js` treat `()` as an empty tuple you can bind. I couldn't settle the right wording, so I left them.
- `public_return.test.js:39-46`: `@denseComputed = (a: Integer, b: Integer)` with `return …` on the next line and no arrow compiles, but `body_arrow.test.js` says a body follows its arrow. This looks like a stale form that's still accepted.
- Test-name strings still use the old forms, for example `'-> (x as Integer) — single positional'` in `return.test.js`, `'subscribe@pub posted to Pub alias, no inline <Type>…'` in `subscribe.test.js:234`, and the "sugared form" describe in `overload.test.js:86`, which duplicates the basic form. I didn't edit them because they are test strings.
- `void_return.test.js:165-166`: "a lineal function nested in a handler would promote to top level and conflict" is not backed by any test I could find.
- `keywords/repeat_in_if.test.js:113` (not my scope) writes `end @tick.`, which compiles, while the parser's convention is `end tick`.

### types
).

CHANGED:
- **`index.md`**:
  - **Optional fields:** "a null field isn't sent" → "a null field is sent as null" (`type_optionality` `whole` test, `type_wire` null-field tests).
  - **Tested Areas and Wire Notes:** the `authority Name` tags are now address tags: `:Point` for the file's own type, `:~W:X` for a type in a protected class, `./svc:Point` for another service's.
  - **Wire Notes:** removed "Absent named fields are omitted". It now says a value is whole and every field is sent, a null one as null. Added that a lone value travels as itself and named values alone as their object.
  - **LLM Rules:** `*Point(1, 2)` is a cell holding a value, not an actor. "Use `*Name(args)` when declaring a cell of the type."
- **`type_wire.test.js`**: header no longer says "present named values" and notes the lone-value and named-only collapse. List-of-type comment: `[T(a:"x")]` goes as `{ a: 'x' }`, not `[[{ a: 'x' }]]`; added the two-element example.
- **`cross_module_ref_fields.test.js`**: `Control` travels as an object because its fields are all named, not because it has an optional field.
- **`type_tag_translation.dom.test.js`**: comment `` `. Point` → `main Point` `` → `` `:Point` → `main:Point` ``.
- **`type_coercion.test.js`**: section comment "sends [Type, "as"]" → sends `{ $as: Type }`.
- **`lambda_ref_invocation.test.js`**: lambda self-address is `#<:fn:@N>`, promoted to `#<selfAddr:fn:@N>`, not `#<:@N>` (the test expects `#<:go.:@0>`).
- **`reference_fields.test.js`**: silent arrow `-> .` → `=> .`. The payload comment now covers named-only types going as an object.
- **`type_optionality.test.js`**: dropped the claim that a view setter gets its value in a wire form where null isn't sent. It now says the omitted nullable field holds null, its default.

### core_types
- **Possible compiler bug** (no file in my scope): `t Text = "hello"; result Text = t.upper` fails with "No type for this DotAccessExpr" (`src/validate.js:2004`). A plain `Text` local should probably give a clear error message, or allow the call.
- **Two possible doc gaps:**
  - `text_methods.md` doesn't list `split`, `lines`, `take`, `from` or `prepend`, though tests cover them. I didn't add them because that would mean new entries.
  - `blob_methods.md` also lacks `take`, `from` and `prepend`.
- **Couldn't verify:**
  - `integer.test.js:72`: the comment "Rust returns Number (JSON layer normalizes)" can't be checked from the tests.
  - `list_methods.test.js:132`: "identity for actor refs" (in the `_bv_eq` equality comment) isn't tested.
- **Unclear wording:**
  - `list_validation.test.js:303-304`: I can't tell what "a call on one that the parser hasn't taken as its method (`List.map(xs, …)`, a cell's bang form)" means; the examples read as the opposite of the point.
  - `index.md`, last bullet of LLM Rules: the new wording comes from the compiler's error message. But `tuple_wire_tag.test.js:9` allows a nested shape as a positional interface arg, `take (Integer, (Integer, b: Text))`, while a named one is refused. Someone should confirm the exact rule.
  - `index.md` (Live Text section): "a value in a structure" being an error isn't tested in this directory.
- **Doc question:** `text_interpolation.test.js:236` still says "Only double-quoted strings support interpolation and backslash escapes", but `=` fenced text supports them too. I left it because the sentence is comparing quote styles.

### keywords
, because fixing them means a test-name change or a runtime claim I couldn't settle. `over.md`, `reduce.md` and `self_as.md` match the tests as written, including the index-param claims, which are tested in `core_types/element_index.test.js`.

CHANGED:
- `__tests__/keywords/repeat_while.test.js` (2 comments): the old text said a tail `repeat` answers `re: []`. The tests show a `!` function answers itself (`re: '#<:>'`), and a private lambda's call completes with nothing to bind. I also removed the stale "nothing here report on the wire" line from the compile-errors banner.
- `__tests__/keywords/repeat_until.test.js`: the "Tail-repeat as Void return" banner now says a `!` function answers itself, matching the tests.
- `__tests__/keywords/subscribe.test.js` (interop step comments): `re:[0]` → `re: 0`, `re:[77]` → `re: 77`, and `$set(77)` → `$set. 77`, matching the asserted wire shapes.
- `__tests__/literals/index.md`: "object fields" → "tuple fields". The test code uses tuples like `(count: 7)`.
- `__tests__/values/index.md`: the orientation sentence now also covers inferred locals, the rule that a name in one block is a local or a cell (not both), and values keeping their kind through an `Anything` param. Those are tested in `inferred_locals`, `cell_or_local` and `values_describe_themselves`.
- `__tests__/keywords/index.md`: the `as` entry now also lists `as` on a call's arg, a cell write, a subscript key and a loop condition. Those are tested in `as_in_args` and `as_in_writes_keys_and_conditions`.

### services
- **`index.js:19` (likely compiler bug):** `formatParam` still writes optional constructor params as `? T`. `notes/optional-params-2026-12-04.md` replaced that with bracketed `[T]`, so `interface.params` for `as *(…)` profiles would show the old form.
- **`services/dependency_injection.test.js:63` (stale test name):** it's called 'comma-separated dependencies compile' but uses two separate `use` lines.
- **`services/dependency_injection.test.js:73`, `:280`, `:308`:** the names say "bare *", which is old syntax for a bare `use`.
- **`services/actor_interface.test.js:279`, `:295`:** the names say "shows ? Type"; the expectations are `["%opt", T]`.
- **`services/actor_interface.test.js:397`:** says "backtick address"; the expectations are plain path strings. `services/interface.test.js:466-485` has the same "backtick address" names.
- **`services/extract.test.js:239`, `:265`:** the names say "interface shows ?"; the document uses `%opt`.
- **`services/interface.test.js:360-382`:** the names say "compresses to *Integer", but the document is JSON with no `*` form.
- **`services/index.md:23` (doc question):** the "Service Document Notation" section describes the text notation (inline `as { … }`, parseInterface), but published service documents are JSON (as `extract.md` says). Should the heading or lead sentence say so?
- **`services/index.md:46-48` (doc question):** it says a cell's `$set` replies with the cell's address. That matches `notes/writes-are-one-way-2026-12-07.md`, but `notes/opre-type-encoding-2026-11-21.md:94` says `$set` doesn't reply, and the emitted `$set` entries have no `re`. Please confirm which is current.
- **`xml/index.md:21` (doc question):** lists "nested tags" as tested, but `xml/tags.test.js` doesn't nest class tags (class tags are self-closing only). Nesting is tested only for host elements in `service_agnostic_template.test.js`. I left it as is.

### syntax
- **`syntax/index.md:15`**: the comment example `fn = (a Integer) -> a * zed \\ inline \\` uses `zed`, which is never defined, so it wouldn't compile under the doc's own "every name is bound" rule. I left it because it only illustrates comment syntax.
- **`syntax/keyword_names.test.js:198`**: the comment calls `update` "a cell's intrinsic (`$update`)", but the test title only mentions `$set`/`$get`, and no test sends `$update` to a cell. I couldn't confirm it either way.
- **`syntax/file_class_grammar.test.js:15-16`**: the claim that a leading `=`, `{` or `->` at file start is a parse error has no test in that file.
- **`destructure/index.md:114`**: the rule "Use `_` only for positional discard" conflicts with `use div: _, ... = HTML` (`syntax/use.test.js:360`), which is a named discard.
- **`operators/prepend.test.js`**: `>>` used inside an expression fails only with a generic "No type for this BinaryExpr" error, and no test covers that case. This may be a missing error message in the compiler.
- **`src/parser.js:3910`** (outside my scope): its comment also says `and`/`or`/`not` are "loosest of all", even though `|>` is looser.
- **`destructure/params.test.js:208-236, 389`**: the test titles still say "bare \*". That's old wording, but I left them because they're test strings.
- **`destructure/params.test.js:375`**: a commented-out stub `describe('destructure params — class roundtrip'…)` is still there and is now redundant.
- **`operators/index.md:118`**: I couldn't verify "a bare `[` there is a destructure" for a type's block. The tests only cover the error for an actor's bare `[key]`.

### plover
- `cam/members_table.test.js:18,51`: the "a & cell" tests use `@ratio *Float`, a `*` cell, yet expect `$set` to be unhandled, while `@val *Integer` accepts `$set`. The syntax pass may have rewritten `&Float` to `*Float`; this looks stale.
- `cam/dependency_address.test.js:91`: builds the remote with `t = Thing(a: 5)`, without `*`. The docs say `*Name(...)`. Are both forms valid?
- `cam_test/set.test.js:138` and `cam/protected_labels.test.js:29+`: the test names say "dotted target" and "$set to . ~name", but the wire forms are now space-delimited (`'~o ~inner'`) and `:~val`. These are test strings, so I left them.
- `browser/factory_end_to_end.dom.test.js:6-10`: I based the `:create:@0` fix on what `closure_child` asserts. The factory test doesn't check the closure address itself.
- `self/self_return.test.js:3`: the comment says the self-return is "typed `:*`, `self::class`", but no test shows that form; outgoing replies are typed `:Box` or `*`. I left it.
- `library/index.md:40`: the example `x *Float = 4.0` compiles, but the tests write `4.0e0` for Float cells. Is `4.0` meant to be a Decimal literal? I left it.
- `cam/remote_instance.test.js` vs `cam/remote_instance.md`: the "a reply nobody is waiting for is ignored" case is tested but not listed under Tested Cases. I didn't add it.

### toplevel
- **TARGET.md:1-36** is an old design sketch in retired syntax (`actor FileRep`, `proc`, `reply`, `---- // Public API //` banners). None of it matches current Brevity. Fixing it means rewriting the file, which is outside an in-place pass. Should it be deleted, rewritten or moved to `notes/`?
- **opre/README.md (`.mjs` section), "A List arrives as its cells (`head`, `tail`), not an array":** the fixture `__tests__/opre/list_text/fixtures/app/sizer.mjs` handles both arrays and cells, and its comment says a one-element List arrives as the bare element. I couldn't settle the exact rule, so I left the sentence alone.
- **opre/README.md (Dir example block):** most of the Brevity-side Dir API (`tickets[k].write!(d, if: null)`, `tickets[k].meta.status!(…)`, `Dir[Doc](…)`) has no test under `__tests__/opre`. `dir.test.js` only exercises the wire protocol through the host. It may be covered by `kanban/bv/__tests__`, which I didn't check.
- **LANGUAGE_OVERVIEW.md (`use!` example):** `Registry.add(use!("./plugin"))` uses an undeclared `Registry` and a non-`!` `add`. It copies the comment in `__tests__/syntax/use_bang.test.js:7`, so I left it, but it doesn't compile on its own.
- **No stale tests found.**

### docs
- `__tests__/functions/subscribe.test.js:223-226`: a stale test comment says `subscribe@<field>` / `subscribe@pub`, but the wire op in the same tests is `$sub`. That file is outside my write scope, so I left it.
- `docs/self-sends-implementation.md`, Rust "Lambdas as Dispatch Handlers": I'm not sure trailing-block lambdas are still passed as `"_lambda_0"` strings. The code suggests lambdas passed to another actor now go as `#<:@N>` addresses and `_lambda_N` survives only in capture keys. I left the example.
- `docs/self-sends-implementation.md`, "Lambdas that read/write outer refs remain as closures" and "BvObject preamble unconditionally included": not verified, left as written.
- `docs/SYNTAX_CRIB.md`: the many semantic one-liners in Effects, Chains, Return Paths and `as` (for example that the `ex` from a failed `as` can't be caught) were spot-checked, not proven test by test. No contradictions turned up.
- `docs/PUBLIC_RELEASE.md`: still accurate. There's still no `LICENSE` file and `package.json` `author` is still empty, so those checklist items remain open.
