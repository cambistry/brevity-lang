import { expectBehavior } from '../helpers.js';

// A request from outside to a function value an inner actor or an instance handed out, at its
// root path (notes/addresses-are-rooted-at-the-file-2026-12-19.md), reaches that function where
// it is; one naming an actor of ours with no such function is unhandled, never another's of
// that name.
describe('a request to a function value at its root path', () => {
  const script = `
    @lam = {
      g = (k Integer) -> k + 1
      return &g
    }
    A = actor {
      h = { 5 }
      @give = { return &h }
    }
    Box = () -> *{
      f = { 8 }
      @mk = {
        g = ((x Integer) -> x + 10, else -> 0)
        return &g
      }
      @hand = { return &f }
    }
    b = Box()
    f = { 1 }
    @ownF = { f() }
    @boxed = { return b.mk() }
    @boxF = { b.hand() }
    @aH = { A.give() }
  `;

  it("reaches an instance's overload, an instance's function and an inner actor's", async () => {
    await expectBehavior(script,
      { input: { id: '0', op: 'boxed', fr: 't' } },
      { output: { id: '0', re: '#<:~Box:1:mk:@0>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }, { args: ['Anything'], re: ['Integer'], writes: false }], to: 't' } },
      { input: { id: '1', op: { '@0': 5 }, ty: 'Integer', to: ':~Box:1:mk:@0', fr: 't' } },
      { output: { id: '1', re: 15, ty: 'Integer', to: 't', fr: ':~Box:1:mk:@0' } },
      { input: { id: '4', op: 'boxF', fr: 't' } },
      { output: { id: '4', re: '#<:~Box:1:~f>', ty: ['%f', { re: [], writes: false }], to: 't' } },
      { input: { id: '2', op: '~f', to: ':~Box:1:~f', fr: 't' } },
      { output: { id: '2', re: 8, ty: 'Integer', to: 't', fr: ':~Box:1:~f' } },
      { input: { id: '5', op: 'aH', fr: 't' } },
      { output: { id: '5', re: '#<:~A:~h>', ty: ['%f', { re: [], writes: false }], to: 't' } },
      { input: { id: '3', op: '~h', to: ':~A:~h', fr: 't' } },
      { output: { id: '3', re: 5, ty: 'Integer', to: 't', fr: ':~A:~h' } },
    );
  });

  it('one the instance has no function at is unhandled', async () => {
    await expectBehavior(script,
      { input: { id: '0', op: 'boxed', fr: 't' } },
      { output: { id: '0', re: '#<:~Box:1:mk:@0>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }, { args: ['Anything'], re: ['Integer'], writes: false }], to: 't' } },
      { input: { id: '1', op: { '@0': 5 }, ty: 'Integer', to: ':~Box:1:nope:@0', fr: 't' } },
      { output: { id: '1', ex: { '@0': 'unhandled' }, to: 't', fr: ':~Box:1:nope:@0' } },
    );
  });
});
