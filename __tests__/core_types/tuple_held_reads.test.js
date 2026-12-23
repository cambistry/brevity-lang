import { expectBehavior } from '../helpers.js';

// A tuple held by its spread is read by its slots, each typed as it is (notes/tuple-is-no-type-2026-12-23.md):
// a slot in arithmetic, a slot read by a closure that captures it, and one of a tuple an `if` gives.
describe('a held tuple read by its slots', () => {
  const script = `
    two = () -> { return 1, 2, k: "a" }
    @arith = {
      ...t = two()
      return 1 + t[1]
    }
    @captured = {
      ...t = (1, k: "a")
      run = () -> t.k
      return run()
    }
    @branched = (n Integer) -> {
      ...t = if (n > 0) (1, k: "a") else (2, k: "b")
      return t.k
    }
  `;

  it('in arithmetic, captured, and from a branch', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'arith', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'captured', fr: 'c' } },
      { output: { id: '2', re: 'a', ty: 'Text', to: 'c' } },
      { input: { id: '3', op: { branched: -1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: 'b', ty: 'Text', to: 'c' } },
      { input: { id: '4', op: { branched: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '4', re: 'a', ty: 'Text', to: 'c' } },
    );
  });
});
