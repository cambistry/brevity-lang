# What orders: numbers and Text

Decided by the user (2027-01-02), reviewing `fix-a-comparison-of-an-integer-and-a-text-compiles`.

## Decision

An ordering (`<`, `<=`, `>`, `>=`) is of two numbers, of one numeric type or two (`n < d`, an
Integer and a Decimal), or of two Texts. Every other pair is refused as it compiles, saying both
types, as `+` is:

- two values of two types that aren't both numbers (`n < t`, `b < n`);
- two values of one type that isn't a number or Text: two Booleans, two Lists, two terms
  (`p < q`), two functions;
- a term or any other declared type against anything (`p < n`).

## Reasons

No test or doc uses an ordering on anything but numbers and Text. The targets' native comparisons
disagree beyond them (js orders arrays as strings and any two objects as false; Erlang orders
lists element by element and maps by size), so a same-type ordering that compiles would mean
something different on each. Refusing is the default until an order is defined.

## Open

1. **What Text's order is.** Text compiles and each target uses its own comparison; nothing yet
   says `"B" < "a"` or `"é" > "z"`. Code-point order is a candidate, though a poor one for names.
   Notes/peers-and-types-2026-12-07.md: "no test or doc shows `<` on Text".
2. **A canonical order for terms**, the first slot compared first, then the next, each scalar by
   its standard order (`true > false`), so `Point(1, 0) > Point(0, 1)`. A design ticket:
   `design-a-canonical-order-for-terms`. Until it's decided, two terms are refused.
