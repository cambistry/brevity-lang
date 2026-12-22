import { expectBehavior } from '../helpers.js';

// A function or a local may be named as a target's runtime names its own: `call` (rust's
// function values were once `call_fn`), its handlers' (`dispatch`, `receive`, `send`), or a name
// in the runtime's own namespace (`bv_call`, `bv_as`). Each is the program's, on every target, and
// apart from a name its escape could meet (`u_bv_call`).

describe('names a runtime uses for its own', () => {
  const script = `
    call = (k Integer) -> { k + 1 }
    bv_call = (k Integer) -> { k + 2 }
    dispatch = (k Integer) -> { k + 3 }
    receive = (k Integer) -> { k + 4 }
    send = (k Integer) -> { k + 5 }
    capture = (k Integer) -> { k + 6 }
    u_bv_call = (k Integer) -> { k + 10 }
    @go = { return call(1), bv_call(1), dispatch(1), receive(1), send(1), capture(1), u_bv_call(1) }
    @local = {
      bv_as Integer = 7
      return bv_as + 1
    }
    @lam = {
      g = (bv_y Integer) -> { bv_y + 1 }
      return g(1)
    }
    K = (u_seed Integer) -> *{ @get = { u_seed } }
    B = (bv_seed Integer) -> *{ @get = { bv_seed } }
    @ctor = { K(3).get() + B(4).get() }
  `;

  it('a function named as one of them is the program\'s; a local, a lambda\'s param and a constructor\'s too', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'go', fr: 'c' } },
      { output: { id: '1', re: [2, 3, 4, 5, 6, 7, 11], ty: ['Integer', 'Integer', 'Integer', 'Integer', 'Integer', 'Integer', 'Integer'], to: 'c' } },
      { input: { id: '2', op: 'local', fr: 'c' } },
      { output: { id: '2', re: 8, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'lam', fr: 'c' } },
      { output: { id: '3', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'ctor', fr: 'c' } },
      { output: { id: '4', re: 7, ty: 'Integer', to: 'c' } },
    );
  });
});
