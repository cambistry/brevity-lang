---
created: 2027-01-02
after: fix-a-read-of-a-field-a-list-hasn-t-says-only-that-it-has-no-type
---
# Fix: an error in an interpolation's part on a string's later line names the string's first line
Follow-up of `fix-a-read-of-a-field-a-list-hasn-t-says-only-that-it-has-no-type` (review, 2027-01-02).

Problem:
```brevity
@go = (t Text) : Text -> "a

b #{t.nope}"
```
"'t.nope': a Text has no field 'nope' (line 1)". The hole is on line 3: an interpolation's part takes the string's first line.

Expect: "(line 3)": a part's line counts the newlines before it in the string. A front test.

## Waits on

`fix-a-read-of-a-field-a-list-hasn-t-says-only-that-it-has-no-type` (Accepted, not landed, 2027-01-02): this is its follow-up, and its fix builds on that branch's. Started once it lands.
