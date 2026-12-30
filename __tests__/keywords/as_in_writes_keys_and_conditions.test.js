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
    ns List[Integer?] = [1, null]
    @key = {
      ts List[Text] = ["x", "y", "z"]
      t Text | null = ts[List.at(ks, 0) as Integer]
      return t
    }
    @keyOfNullable = {
      ts List[Text] = ["x", "y", "z"]
      t Text | null = ts[List.at(ns, 0) as Integer]
      u Text | null = List.at(ts, List.at(ns, 0) as Integer)
      return t, u
    }
    vals List[Integer] = [5, 6, 7]
    @scan = {
      j *Integer = 0
      repeat while List.at(vals, List.at(ks, j) as Integer) != 5 { j <- j + 1 }
      return j
    }
    @loop = (n Integer) -> {
      j *Integer = 0
      repeat while (List.at(ks, 0) as Integer) + j < n { j <- j + 1 }
      return j
    }
  `;

  it('a cell write takes its value as the type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'write!': 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 'b', ty: 'Text', to: 'c' } },
    );
  });

  it('a subscript takes its key as the type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'key', fr: 'c' } },
      { output: { id: '1', re: 'z', ty: 'Text', to: 'c' } },
    );
  });

  it("a subscript's key, and a built-in's arg, take a nullable read as the type", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'keyOfNullable', fr: 'c' } },
      { output: { id: '1', re: ['y', 'y'], ty: ['Text', 'Text'], to: 'c' } },
    );
  });

  it("a loop's condition reads a built-in's arg as the type, each time it's tested", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'scan', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it('a loop\'s condition reads an operand in parens as the type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { loop: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
    );
  });
});
