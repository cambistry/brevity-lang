import { expectBehavior } from '../helpers.js';

// An instance a class's handler makes and replies out is called as any instance is: on the reply
// where it stands (`Outer(k).make(1).get()`), bound first, and as a sum's operand.
describe("an instance made in a class's handler, replied out", () => {
  const script = `
    Outer = (k Integer) -> *{
      inner = (k Integer, j Integer) -> *{ @get = { k + j } }
      @make = (j Integer) -> { return inner(k, j) }
    }
    @chained = (k Integer) -> { Outer(k).make(1).get() }
    @bound = (k Integer) -> {
      o = Outer(k)
      i = o.make(1)
      return i.get()
    }
    @summed = (k Integer) -> {
      o = Outer(k)
      return o.make(2).get() + 1
    }
  `;

  it('answers as it was made', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { chained: 40 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 41, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { bound: 40 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 41, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: { summed: 40 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: 43, ty: 'Integer', to: 'c' } });
  });
});
