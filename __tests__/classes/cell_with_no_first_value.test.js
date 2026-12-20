import { expectBehavior } from '../helpers.js';

// A class's cell declared with no first value (`n *Integer`) holds none until it's set, as a
// file's does: first in the class, or after another line.
describe("a class's cell with no first value", () => {
  const script = `
    Bx = () -> *{
      n *Integer
      @set! = (k Integer) -> { n <- k }
      @get = { return n }
    }
    By = () -> *{
      @a = { return 1 }
      n *Integer
      @set! = (k Integer) -> { n <- k }
      @get = { return n }
    }
    b = Bx()
    c = By()
    @first! = {
      b.set!(4)
      return b.get()
    }
    @after! = {
      c.set!(5)
      return c.get()
    }
  `;

  it('first in the class, is set and read', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'first!', fr: 'c' } },
      { output: { id: '1', re: 4, ty: 'Integer', to: 'c' } });
  });

  it('after another line, is set and read', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'after!', fr: 'c' } },
      { output: { id: '1', re: 5, ty: 'Integer', to: 'c' } });
  });
});
