import { expectBehavior } from '../helpers.js';

// A destructure of a reply whose shape has optional entries (`Integer?`): each item takes its
// entry's type, an optional one too, so a reply of them goes with its tags, no type written.
describe('a destructure of a shape with optional entries', () => {
  const script = `
    g = (n Integer) : (Integer?, Integer, k: Integer?) -> {
      if n > 0 { return null, n, k: n + 1 }
      return n, n, k: null
    }
    @f = (n Integer) -> {
      _, p, :k = g(n)
      return :p, :k
    }
  `;

  it("replies each item tagged by its entry's type, a value or a null", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { f: 2 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: { p: 2, k: 3 }, ty: { p: 'Integer', k: 'Integer' }, to: 'c' } },
      { input: { id: '2', op: { f: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: { p: 0, k: null }, ty: { p: 'Integer', k: 'null' }, to: 'c' } },
    );
  });
});
