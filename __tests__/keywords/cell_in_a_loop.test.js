import { expectBehavior } from '../helpers.js';

// A loop's body holds a cell of its own as a function's body does: set anew each time round, and
// read in its place by a function value written beside it.
describe('a cell declared in a loop’s body', () => {
  const script = `
    @doubled = (c Integer) -> {
      t *Integer = 0
      i *Integer = 0
      repeat while (i < c) {
        i <- i + 1
        j *Integer = i
        j <- j * 2
        t <- t + j
      }
      return t
    }
    @nested = (c Integer) -> {
      t *Integer = 0
      i *Integer = 0
      repeat while (i < c) {
        i <- i + 1
        k *Integer = 0
        repeat while (k < i) {
          k <- k + 1
          t <- t + k
        }
      }
      return t
    }
    @read = (c Integer) -> {
      t *Integer = 0
      i *Integer = 0
      repeat while (i < c) {
        i <- i + 1
        j *Integer = i * 10
        add = (x Integer) -> x + j
        s Integer = add(t)
        t <- s
      }
      return t
    }
  `;

  it('is set anew each time round', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { doubled: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 12, ty: 'Integer', to: 'c' } });
  });

  it('is never made where the loop doesn’t run', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { doubled: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 0, ty: 'Integer', to: 'c' } });
  });

  it('counts an inner loop', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { nested: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 10, ty: 'Integer', to: 'c' } });
  });

  it('is read by a function value written beside it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { read: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 60, ty: 'Integer', to: 'c' } });
  });
});
