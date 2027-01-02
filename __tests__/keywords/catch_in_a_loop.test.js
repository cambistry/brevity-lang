import { expectBehavior } from '../helpers.js';

// A value `catch` bound in a loop's body stands as it does in a function's: each time round, its
// block's value or the value its label is given.
describe('a value catch bound in a loop', () => {
  const script = `
    @inLoop = (c Integer) -> {
      t *Integer = 0
      i *Integer = 0
      repeat while (i < c) {
        i <- i + 1
        v Integer = catch #a {
          h = (j Integer) -> j * 3
          if (i == 2) #a(0)
          w = h(i)
          w
        }
        t <- t + v
      }
      return t
    }
    @twice = (c Integer) -> {
      t *Integer = 0
      i *Integer = 0
      repeat while (i < c) {
        i <- i + 1
        v Integer = catch #a {
          if (i == 1) #a(10)
          i
        }
        u Integer = catch #b {
          if (i == 3) #b(100)
          i * 2
        }
        t <- t + v + u
      }
      return t
    }
  `;

  it('gives its block’s value, or its label’s', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { inLoop: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 12, ty: 'Integer', to: 'c' } });
  });

  it('is never bound where the loop doesn’t run', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { inLoop: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 0, ty: 'Integer', to: 'c' } });
  });

  it('stands twice in one body, one replying a cell', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { twice: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 121, ty: 'Integer', to: 'c' } });
  });
});
