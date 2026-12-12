import { expectBehavior } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// >> prepend operator — mutates a stateful list ref by adding the LHS value to
// the head. Right-associative; the chain `a >> b >> *list` is equivalent to
// concatenating [a, b] onto the front of *list (final: [a, b, ...orig]).
// Statement-level only: validate.js rejects `>>` used as a sub-expression.
// ═══════════════════════════════════════════════════════════════════════════════

describe('>> single-value prepend', () => {
  const script = `
      @one = () -->
        ns *List[Integer] = [2, 3]
        1 >> ns
        return result: ns
      end @one

      @ontoEmpty = () -->
        ns *List[Integer] = []
        42 >> ns
        return result: ns
      end @ontoEmpty
  `;
  it('prepends to a non-empty list', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'one', from: 'c' } },
      { output: { id: '1', ty: { result: ['%t', 'List', ['Integer', 'Integer', 'Integer']] }, re: { result: [1, 2, 3] }, to: 'c' } },
    );
  });
  it('prepends to an empty list', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'ontoEmpty', from: 'c' } },
      { output: { id: '2', ty: { result: ['%t', 'List', 'Integer'] }, re: { result: 42 }, to: 'c' } },
    );
  });
});

describe('>> chained prepends', () => {
  const script = `
      @two = () -->
        ns *List[Integer] = [3, 4]
        1 >> 2 >> ns
        return result: ns
      end @two

      @three = () -->
        ns *List[Integer] = [4]
        1 >> 2 >> 3 >> ns
        return result: ns
      end @three
  `;
  it('two-value chain — final order matches source order', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'two', from: 'c' } },
      { output: { id: '1', ty: { result: ['%t', 'List', ['Integer', 'Integer', 'Integer', 'Integer']] }, re: { result: [1, 2, 3, 4] }, to: 'c' } },
    );
  });
  it('three-value chain', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'three', from: 'c' } },
      { output: { id: '2', ty: { result: ['%t', 'List', ['Integer', 'Integer', 'Integer', 'Integer']] }, re: { result: [1, 2, 3, 4] }, to: 'c' } },
    );
  });
});
