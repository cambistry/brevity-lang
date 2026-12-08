import { expectBehavior } from '../helpers.js';

describe('Runtime errors', () => {
  const script = `
    @arityMismatch = () -->
      nums List[Integer] = [1, 2, 3]
      [a Integer, b Integer] = nums
      return result: 0
    end @arityMismatch

    @emptyHead = () -->
      nums List[Integer] = []
      [h Integer] = nums
      return result: h
    end @emptyHead

    @tooShort = () -->
      nums List[Integer] = [1]
      [a Integer, b Integer] = nums
      return result: 0
    end @tooShort
  `;

  it('list arity mismatch — [a, b] = [1, 2, 3] without discard', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'arityMismatch', from: 'c' } },
      { output: { id: '1', ex: { 'arityMismatch': 'error' }, to: 'c' } },
    );
  });

  it('head of empty list — [h] = []', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'emptyHead', from: 'c' } },
      { output: { id: '2', ex: { 'emptyHead': 'error' }, to: 'c' } },
    );
  });

  it('head of too-short list — [a, b] = [1]', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'tooShort', from: 'c' } },
      { output: { id: '3', ex: { 'tooShort': 'error' }, to: 'c' } },
    );
  });
});
