---
created: 2026-12-18
commit: https://github.com/cambistry/brevity-lang/compare/main...t/a-union-arg-to-a-builtin-s-typed-param-isn-t-refused
---
# Fix: a union arg to a builtin's typed param isn't refused

Found working `a-value-head-folded-into-a-clause-hides-the-clause-s-reply-type`; the same on
`main` (2bfac507).

Problem:

```brevity
@size = (v Text | Integer) -> Text.size(v)
```

compiles; so do `Text.size(if (n == 0) "z" else n)` and `Text.size(f(n))` where `f` replies
`Text | Integer`. `Text.size(n)`, `n Integer`, is rightly refused ("'Text.size' takes a Text, got an
Integer"). Run, `Text.size(f(0))` replies `ex: error` on js and erlang (even for `"z"`), and rust
`re: 1`, `Text.size(f(5))` rust `re: 0`.

Expect: an arg whose type a builtin's param doesn't take whole (a union with a member it doesn't
take) is refused as a lone wrong type is, "'Text.size' takes a Text, got Text | Integer", with a
compile-error test; a `Text` arg run on every target.

## Done

`checkTextArgsAndOperands` (src/validate.js) passed a union over as unknown. A union is known
(every value is typed): its members bar null (`checkNullableUses` judges null where a guard can be
seen) are judged, and one the param doesn't take refuses the arg, "'Text.size' takes a Text, got
Text | Integer". It's the check every Text and Blob function's subject and typed args go through,
and `Text.size`/`Blob.size`.

Tests: `__tests__/core_types/text_methods.test.js`: compile errors for a union param, an `if` of a
Text and an Integer, a call replying either; a Text that may be null, guarded, compiling; and
run, every target, `Text.size` of it (`3`).

### Probed

js compile, `main` (a87d98fb) beside the branch; validation is shared.

| Shape | `main` | branch |
|---|---|---|
| the ticket's: `(v Text \| Integer) -> Text.size(v)` | compiles | refused |
| `Text.size(if (n == 0) "z" else n)` | compiles | refused |
| `Text.size(f(n))`, `f` replying `Text \| Integer` | compiles (js, erlang `ex: error` run) | refused |
| `(v Text \| null) -> if (v != null) Text.size(v) else 0` | compiles | compiles; `3` (test) |
| the suite's Text and Blob calls | | full js green |

## Sent back from review (2026-12-19)

1. **Regression: an `as` assertion on a union arg is refused, wrongly.** The check reads the arg's
   `ty` (the union), not its assertion (`attestedAsEnc`, which the same walk reads for an
   interpolation's parts). It's the form the nullable error suggests.

   ```brevity
   @asT = (v Text | Integer) -> Text.size(v as Text)
   ```

   | | `main` | branch |
   |---|---|---|
   | js / erlang | `3` | refused: "takes a Text, got Text \| Integer" |
   | rust | compiles | refused |

   `(v Text | Integer | null)` with `v as Text` the same (`main`: `4`).

2. **A pattern slot given Text or Regex is refused, wrongly:**
   `Text.contains(t, if (c) "a" else /b+/)`, `Text.split` the same ("arg 2 takes a Text, got Text |
   Regex"). Both are kinds the slot takes; only a lone `Regex` is let through. On `main` it
   compiled, and the Regex side replied `ex: error` on js and erlang.

### Before readying again

1. An arg judged by its `as` where it has one (`attestedAsEnc ?? ty`): `Text.size(v as Text)` for
   `v Text | Integer` compiles and replies `3`, a runtime test every target.
2. A pattern arg whose members are all its own kind or `Regex` passes the check: a test of
   `Text.contains(t, if (c) "a" else /b+/)`. Its run-time error on the Regex side, if not fixed
   here, filed (Exterminate) and named.

## Closed (2026-12-29)

Merged into `a-wrong-type-given-to-a-service-a-builtin-or-a-field-compiles`. Its branch `t/a-union-arg-to-a-builtin-s-typed-param-isn-t-refused` is kept until
that ticket lands: don't delete it.
