import { expectBehavior } from '../helpers.js';

// A local function named (`&w`) to a List function inside an `if`'s branch, where the
// function is held as a value: called for each element as it is outside the branch.

describe('a named lambda given to a List function in a branch', () => {
  const script = String.raw`
    @guard = (n Integer) -> {
      w = (x Integer) -> x + 1
      if n == 0 {
        ys List[Integer] = List.map([1, 2], &w)
        return ys
      }
      return [0]
    }
    @captures = (n Integer) -> {
      k Integer = n * 10
      w = (x Integer) -> x + k
      if n > 0 {
        ys List[Integer] = List.map([1, 2], &w)
        return ys
      }
      return [0]
    }
    @elseBranch = (n Integer) -> {
      w = (x Integer) -> x * 2
      if n == 0 {
        return [0]
      } else {
        ys List[Integer] = List.map([3, 4], &w)
        return ys
      }
    }
    @folded = (n Integer) -> {
      add = (a Integer, x Integer) -> a + x
      if n == 0 {
        t Integer = reduce 10, [1, 2, 3], &add
        return t
      }
      return 0
    }
  `;

  it('in a guard, and past it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { guard: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: [2, 3], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
      { input: { id: '2', op: { guard: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 0, ty: ['%t', 'List', 'Integer'], to: 'c' } },
    );
  });

  it('reading a name of the body around it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { captures: 2 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: [21, 22], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
    );
  });

  it('in an else branch', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { elseBranch: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: [6, 8], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
    );
  });

  it('folded', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { folded: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 16, ty: 'Integer', to: 'c' } },
    );
  });
});
