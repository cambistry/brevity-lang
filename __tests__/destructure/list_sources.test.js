import { expectBehavior } from '../helpers.js';

// A List's destructure (`[h, ...t] = …`) takes apart any value that is a List: a call's
// reply, a call on an instance's, a param past a guard, a capture, a declared type's
// elements; in a branch, and in a function called inline.
describe('a List\'s destructure, of each source', () => {
  const script = `
    term Entry(key: Text, time: Integer)
    nums = () -> { return [4, 5] }
    Box = *{
      @xs *List[Integer] = [4, 5]
      @get = { @xs }
    }
    b = Box()
    sum = (xs List[Integer]) : Integer -> {
      if List.size(xs) == 0 { return 0 }
      [h, ...t] = xs
      return h + sum(t)
    }

    @fromCall = {
      [h, ...t] = nums()
      return h, t
    }
    @instanceReply = {
      [h, ...t] = b.get()
      return h, t
    }
    @recursive = { return sum([4, 5, 6]) }
    @inLambda = {
      xs List[Integer] = [4, 5]
      f = () -> {
        [h, ...t] = xs
        return h
      }
      return f()
    }
    @entry = {
      es List[Entry] = [Entry(key: "a", time: 1)]
      [h, ...t] = es
      return h.key, h.time + 1
    }
    @inBranch = (n Integer) -> {
      if n > 0 {
        [h, ...t] = nums()
        return h
      }
      return 0
    }
    @pastGuard = (xs List[Integer]) -> {
      if List.size(xs) == 0 { return 0 }
      [h, ...t] = xs
      return h
    }
    @noRest = {
      [x, y] = nums()
      return x + y
    }
    @inlined = {
      f = (xs List[Integer]) -> {
        [h, ...t] = xs
        return h
      }
      return f([4, 5])
    }
  `;

  it('a call\'s reply, and a call\'s on an instance', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'fromCall', from: 'c' } },
      { output: { id: '1', re: [4, 5], ty: ['Integer', ['%t', 'List', 'Integer']], to: 'c' } },
      { input: { id: '2', op: 'instanceReply', from: 'c' } },
      { output: { id: '2', re: [4, 5], ty: ['Integer', ['%t', 'List', 'Integer']], to: 'c' } },
    );
  });

  it('a param, past a guard, in a recursive function', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'recursive', from: 'c' } },
      { output: { id: '3', re: 15, ty: 'Integer', to: 'c' } },
    );
  });

  it('a lambda\'s capture, and a lambda\'s param in one called inline', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: 'inLambda', from: 'c' } },
      { output: { id: '4', re: 4, ty: 'Integer', to: 'c' } },
      { input: { id: '5', op: 'inlined', from: 'c' } },
      { output: { id: '5', re: 4, ty: 'Integer', to: 'c' } },
    );
  });

  it('a List of a declared type, its head\'s fields replied', async () => {
    await expectBehavior(script,
      { input: { id: '6', op: 'entry', from: 'c' } },
      { output: { id: '6', re: ['a', 2], ty: ['Text', 'Integer'], to: 'c' } },
    );
  });

  it('a call\'s reply in a branch, a param past a guard, and a call\'s taken whole', async () => {
    await expectBehavior(script,
      { input: { id: '7', op: [[1], 'inBranch'], ty: 'Integer', from: 'c' } },
      { output: { id: '7', re: 4, ty: 'Integer', to: 'c' } },
      { input: { id: '8', op: [[[7, 8]], 'pastGuard'], ty: ['%t', 'List', ['Integer', 'Integer']], from: 'c' } },
      { output: { id: '8', re: 7, ty: 'Integer', to: 'c' } },
      { input: { id: '9', op: [[[]], 'pastGuard'], ty: ['%t', 'List'], from: 'c' } },
      { output: { id: '9', re: 0, ty: 'Integer', to: 'c' } },
      { input: { id: '10', op: 'noRest', from: 'c' } },
      { output: { id: '10', re: 9, ty: 'Integer', to: 'c' } },
    );
  });
});
