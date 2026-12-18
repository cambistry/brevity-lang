# Run Smoke Tests

LLM orientation: this directory verifies that emitted JavaScript can be executed by the test runner, and that separately compiled actors can be run together.

## Tested Behavior

- An empty script produces output that runs without error.
- Malformed JavaScript throws, proving the runner is actually executing code.
- `runActors` wires several actors by name: a post to another actor's name is delivered to it, and anything addressed outside the network is external ([`run_actors.test.js`](run_actors.test.js)).

This is infrastructure coverage, not source-language syntax guidance.
