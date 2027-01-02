---
created: 2027-01-02
branch: t/fix-rust-runs-an-overload-s-decimal-clause-for-an-integer-held-as-anything
---
# Fix: rust runs an overload's Decimal clause for an Integer held as Anything
Follow-up of `a-literal-arg-to-an-overloaded-function-picks-its-clause-differently-per-target` (review, 2027-01-02).

Problem: the front end picks the clause of every call it can settle. A call it can't settle is matched at run time, and rust's matcher lets an Integer into the Decimal clause:
```brevity
first = (x Decimal) -> "decimal"
first << (x Integer) -> "integer"
@any = (v Anything) -> first(v)
```
```
→ { id: '4', op: { any: 2 }, ty: 'Integer', fr: 'c' }
← js, erlang: { id: '4', re: 'integer', ty: 'Text', to: 'c' }
← rust:       { id: '4', re: 'decimal', ty: 'Text', to: 'c' }
```
A public `@first` sent `{ first: 2 }` from outside replies "integer" on rust; only the in-process match is wrong.

Expect: rust replies "integer", as js and erlang do, with a runtime test on every target.

## Done

Commit 0876d46bc on `t/fix-rust-runs-an-overload-s-decimal-clause-for-an-integer-held-as-anything`.

- **Cause:**
  - rust's `bv_value_fits` (src/codegen/rust/types.js), the in-process clause fit, took any number for a `Decimal` or `Float` param.
  - Met on the way: rust's `self_send_msg` dropped `handle_op`'s `handled`. A call no clause takes replied `null` there, where js and erlang fail it. On `main`, a Boolean given to an `Integer`/`Text` overload replies `re: null`.
- **Fix:**
  - A `Decimal` or `Float` param fits a `Dec` or `Float` value, not an `Int`. An `as` still converts one (`bv_as_try`, unchanged).
  - A self-send no arm answers fails, as one from outside does.
  - Both are runtime code, rust's alone, matching the rule js and erlang already keep. The front end decides nothing new.
- **Tests:** `functions/overload_by_a_number_s_kind.test.js`, on every target: the ticket's example, a Decimal, a value no clause fits (`ex`), and a Text.

### Probed

| Case | js | erlang | rust main / branch |
|---|---|---|---|
| `first(2)` held as Anything (Decimal, Integer clauses) | not probed (the ticket: integer) | not probed (the ticket: integer) | decimal / integer |
| `first(2.5)` | not probed | not probed | decimal / decimal |
| `only(2)` (Decimal, Text clauses), main | error | error | decimal / error |
| `only(2.5)`, `only("a")` | decimal, text | decimal, text | decimal, text / same |
| `two(true)` (Integer, Text clauses) | error | error | `re: null` / error |
| tests: the new test on 4 targets; rust; js | 16; 5140; 5140 passed, shuffled | | |

## Set aside (2027-01-02)

Its readying failed as the disk filled (ENOSPC), on erlang `classes/outer_reads.test.js`, which this rust-only change doesn't reach. Its commit is on `t/fix-rust-runs-an-overload-s-decimal-clause-for-an-integer-held-as-anything`. To resume, rerun that test on erlang, then ready it again.
