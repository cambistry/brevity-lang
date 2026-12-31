import { expectBehavior } from '../helpers.js';

// A function value's tag says whether it writes, settled wherever the value is made: a local
// function by its name, a lambda by its body; an instance's own lambda replied out of the file, and
// one handed to it and back, alike.
describe("a function value's writes", () => {
  const script = `
    Box = () -> *{
      @mine = { return () -> 9 }
      @hand = (f () -> (Integer)) -> { return f }
    }
    @ownOut = {
      b = Box()
      return b.mine()
    }
    @back = {
      b = Box()
      return b.hand(() -> 7)
    }
    @local = (k Integer) -> {
      g = (x Integer) -> x + k
      return &g
    }
  `;

  it('goes out in its tag, writing nothing', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'ownOut', fr: 'c' } },
      { output: { id: '1', re: '#<:~Box:1:mine:@0>', ty: ['%f', { re: ['Integer'], writes: false }], to: 'c' } },
      { input: { id: '2', op: 'back', fr: 'c' } },
      { output: { id: '2', re: '#<:back:@0>', ty: ['%f', { re: ['Integer'], writes: false }], to: 'c' } },
      { input: { id: '3', op: { local: 2 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: '#<:local:g:1>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }], to: 'c' } },
    );
  });
});
