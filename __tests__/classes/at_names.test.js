import { expectBehavior } from '../helpers.js';

// Inside an actor, `a`, `@a` and `#a` are different names, for functions and classes
// (notes/session-2026-11-02-at-names.md); outside, only `@a` is seen.

describe('a, @a and #a are different names — at runtime', () => {
  const script = `
    helper = () -> 3
    W = () -> *{
      @helper = () -> 4
      @file = { x Integer = helper(); return x }
      @own = { x Integer = @helper(); return x }
    }
    @Box = () -> *{ @who = () -> "p" }
    a = @Box()
    b = @Box()
    @viaFile = {
      w = W()
      k Integer = w.file()
      return k
    }
    @viaOwn = {
      w = W()
      k Integer = w.own()
      return k
    }
  `;

  it('a class calls its file\'s helper by the bare name', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaFile', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
    );
  });

  it('a class calls its own @helper by that name', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaOwn', fr: 'c' } },
      { output: { id: '1', re: 4, ty: 'Integer', to: 'c' } },
    );
  });

  // Each actor has its ID as it's made (notes/instance-address-at-new-2026-11-30.md): two
  // built in the file come before the one $new makes, on every target.
  it('#new numbers its actor after those already made', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$new', to: ':Box', fr: 'c' } },
      { output: { id: '1', re: '#<:Box:3>', ty: ':Box', to: 'c', fr: ':Box' } },
    );
  });
});
