import { expectBehavior } from '../helpers.js';

// An `as` is read where its value is: on a cell write's value (`c <- v as Text`), on a
// subscript's key (`xs[v as Integer]`), and on an operand in parens in a loop's condition
// (`repeat while (v as Integer) + 1 <= n {`). The first two are bound first, as an arg's is
// (src/validate.js hoistArgAs). notes/as-precedence-2026-12-01.md.

describe('as in a write, a key and a condition', () => {
  const script = `
    ws List[Anything] = ["a", "b", "c"]
    ks List[Anything] = [2, 0]
    shown *Text = ""
    @write! = (k Integer) -> {
      shown <- List.at(ws, k) as Text
      return shown
    }
    @key = {
      ts List[Text] = ["x", "y", "z"]
      t Text | null = ts[List.at(ks, 0) as Integer]
      return t
    }
    @loop = (n Integer) -> {
      j *Integer = 0
      repeat while (List.at(ks, 0) as Integer) + j < n { j <- j + 1 }
      return j
    }
  `;

  it('a cell write takes its value as the type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[1], 'write!'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: ['b'], ty: ['Text'], to: 'c' } },
    );
  });

  it('a subscript takes its key as the type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'key', from: 'c' } },
      { output: { id: '1', re: ['z'], ty: ['Text'], to: 'c' } },
    );
  });

  it('a loop\'s condition reads an operand in parens as the type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[5], 'loop'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: [3], ty: ['Integer'], to: 'c' } },
    );
  });
});
