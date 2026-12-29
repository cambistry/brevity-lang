import { expectBehavior } from '../helpers.js';

// A cell of a writing function's type takes a lambda whatever the type's reply: `self`, silent `.`
// or none, `()`, the literal taking the slot's (as `writing_function_slots.test.js` does a value's).
// A call through each writes.
describe("a cell of a writing function's type, by its reply", () => {
  const script = `
    c *Integer = 0
    cs *() => self = () -> { c <- c + 1 }
    cd *() => . = () -> { c <- c + 10 }
    cu *() => () = () -> { c <- c + 100 }
    @self! = {
      cs()
      return c
    }
    @silent! = {
      cd()
      return c
    }
    @none! = {
      cu()
      return c
    }
  `;

  it('self, silent or none, each called through writes', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'self!', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'silent!', fr: 'c' } },
      { output: { id: '2', re: 11, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'none!', fr: 'c' } },
      { output: { id: '3', re: 111, ty: 'Integer', to: 'c' } },
    );
  });
});
