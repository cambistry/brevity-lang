import { expectBehavior } from '../helpers.js';

// A class calling a writer while constructing is named for it (`Box!`), and runs it as it's made.
describe('a class that writes while constructing', () => {
  const script = `
    k *Integer = 0
    step! = () -> {
      k <- k + 1
      return 1, 2
    }
    Box! = () -> *{
      p, q = step!()
      @sum = { p + q }
    }
    @go! = { box = Box!(); return box.sum() }
  `;

  it('runs the writer, and holds what it replied', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'go!', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '2', test: { get: '~k' }, fr: 't' } },
      { output: { id: '2', re: 1, ty: 'Integer', to: 't' } },
    );
  });
});
