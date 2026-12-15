import { expectBehavior } from '../helpers.js';

// A handler's reply may be a call of a lambda it binds: its last line, a `return`, or within an
// expression there.

describe('a handler replying a call of its own lambda', () => {
  const script = `
    @tail = (n Integer) -> {
      f = (j Integer) -> j * 2
      f(n)
    }
    @returned = (n Integer) -> {
      f = (j Integer, k Integer) -> j * k
      return f(n, 3)
    }
    @within = (n Integer) -> {
      f = (j Integer) -> j * 2
      f(n) + 1
    }
    @noArgs = {
      q = () -> 4
      q()
    }
    @through = {
      q = () -> 4
      w = () -> q()
      return w()
    }
    viaPrivate = {
      q = () -> 5
      q()
    }
    @private = { return viaPrivate() }
    K = *{
      @g = {
        q = () -> 6
        q()
      }
    }
    k = K()
    @inClass = { return k.g() }
    named = (f () -> (Integer)) -> { return k: f() }
    @named = { return named(() -> 7) }
  `;

  it('replies its value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[3], 'tail'], ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 6, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: [[3], 'returned'], ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 9, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: [[3], 'within'], ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: 7, ty: 'Integer', to: 'c' } },
    );
  });

  it('of no args, through another lambda, in a private function and a class\'s function; and a function value\'s call, named', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'noArgs', fr: 'c' } },
      { output: { id: '1', re: 4, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'through', fr: 'c' } },
      { output: { id: '2', re: 4, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'private', fr: 'c' } },
      { output: { id: '3', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'inClass', fr: 'c' } },
      { output: { id: '4', re: 6, ty: 'Integer', to: 'c' } },
      { input: { id: '5', op: 'named', fr: 'c' } },
      { output: { id: '5', re: { k: 7 }, ty: { k: 'Integer' }, to: 'c' } },
    );
  });
});
