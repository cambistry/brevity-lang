---
created: 2027-01-02
---
# Design a canonical order for terms

From the review of `fix-a-comparison-of-an-integer-and-a-text-compiles` (the user, 2027-01-02).

Today: an ordering is of two numbers or two Texts; two terms are refused as they compile
(notes/what-orders-2027-01-02.md, Open 2).

Expect: a decision, in a note, on ordering terms out of the box. The user's suggestion: the first
slot compared first, then the next, each scalar field by its standard order (`true > false`, and
so on):
```brevity
term Point(Integer, Integer)
Point(1, 0) > Point(0, 1)   \ true
```
To settle:
1. The standard order of each scalar: Boolean, Integer beside Decimal, Text (Open 1 of the note),
   `null` and an optional field.
2. Fields that aren't scalars: a List, a nested term, a union, a function (refused, or ordered
   in turn).
3. Named fields: their declared order, whatever order a literal writes them in.
4. Whether a term can declare an order of its own instead, and how `==` relates to it.
5. One order on every target, lowered in the front end, not each target's native comparison.
