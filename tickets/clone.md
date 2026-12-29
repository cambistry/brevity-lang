---
created: 2026-04-08
---
# Add `clone`: any actor can be copied, with its subactors

Expect: any actor/process can be cloned. It results in a recursive copy of the actor and its hosted subactors.

The deep clone is easiest, as otherwise we would need to consider what initialization means for every subprocess in the actor scope.

Expect: cloning should create a new process running the same code/interface, and repopulating the dest scope to match the source. It should NOT simply run the constructor function. This is done recursively for each subprocess in scope to create new copies.

Question: what about closures for child constructors?
