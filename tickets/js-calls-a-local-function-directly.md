---
created: 2026-12-02
---
# js should call a private function or lambda directly, not as a message to itself

From `profile-the-bv-board`: about 60% of a bv board key's CPU is `#selfSend` → `#dispatch`: a private function or a lambda (one per element of a `List.map`) is called as a message to the actor itself, a pending promise and a scan of ~100 handler arms with their type checks. Some functions already compile to direct methods (`#titleOfFn`); find why others don't (`~cardOf`, `~rowOf`, `~_lambda_9`), and call them directly wherever the callee is local, keeping the semantics a self-message gives (its order, its `(:from)`). Measure with `node kanban/profile-bv.mjs`.

Note: this must be a compiler optimization pass, not core compilation, and must be provable the same as the rigorous approach.

## Blocked

Waits on `fix-the-bv-board-s-first-push-test-sees-lists-in-another-order`: its sync test failed
both landings, right after the full suite (it passes alone). The work is done and green on the
branch (`WIP:` commit): full suite 18,912, browser 6,011; landing message in the scratchpad.
Next: land it once the flake's fix is on `main` (`git rebase main`, then `land.mjs`).
