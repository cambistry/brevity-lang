import { expectBehavior } from '../helpers.js';

// A request from outside to a function value an actor in the file handed out, at its root path
// (notes/addresses-are-rooted-at-the-file-2026-12-19.md), is a call there: a lambda's address, or a
// function whose value has left the file. Any other naming that actor is unhandled, never another
// function of its name.
describe('a request to a function value at its root path', () => {
  const script = `
    Box = () -> *{
      @mk = {
        g = ((x Integer) -> x + 10, else -> 0)
        return &g
      }
      f = () : Integer -> 8
      @hand = { return &f }
    }
    b = Box()
    @boxed = { return b.mk() }
    @boxF = { return b.hand() }
    A = actor {
      c *Integer = 0
      h = () : Integer -> 5
      k = () : Integer -> 7
      inc! = () -> { c <- c + 1 }
      @give = { return &h }
      @giveInc = { return &inc! }
    }
    Cap = (n Integer) -> *{
      c *Integer = 0
      inc! = () -> { c <- c + 1 }
      @cap = { return (x Integer) : Integer -> x + n }
      @give = { return &inc! }
      @count = { return c }
    }
    cb = Cap(1)
    @capped = { return cb.cap() }
    @gave = { return cb.give() }
    @count = { return cb.count() }
    @giveInc = { return A.giveInc() }
    @given = { return A.give() }
    own = () : Integer -> 6
    @ownF = { return &own }
  `;

  it("reaches an instance's lambda, an instance's function and an inner actor's", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'boxed', fr: 't' } },
      { output: { id: '1', re: '#<:~Box:1:mk:@0>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }, { args: ['Anything'], re: ['Integer'], writes: false }], to: 't' } },
      { input: { id: '2', op: { '@0': 5 }, ty: 'Integer', to: ':~Box:1:mk:@0', fr: 't' } },
      { output: { id: '2', re: 15, ty: 'Integer', to: 't', fr: ':~Box:1:mk:@0' } },
      { input: { id: '3', op: 'boxF', fr: 't' } },
      { output: { id: '3', re: '#<:~Box:1:~f>', ty: ['%f', { re: ['Integer'], writes: false }], to: 't' } },
      { input: { id: '4', op: '~f', to: ':~Box:1:~f', fr: 't' } },
      { output: { id: '4', re: 8, ty: 'Integer', to: 't', fr: ':~Box:1:~f' } },
      { input: { id: '5', op: 'given', fr: 't' } },
      { output: { id: '5', re: '#<:~A:~h>', ty: ['%f', { re: ['Integer'], writes: false }], to: 't' } },
      { input: { id: '6', op: '~h', to: ':~A:~h', fr: 't' } },
      { output: { id: '6', re: 5, ty: 'Integer', to: 't', fr: ':~A:~h' } },
      { input: { id: '7', op: 'ownF', fr: 't' } },
      { output: { id: '7', re: '#<:~own>', ty: ['%f', { re: ['Integer'], writes: false }], to: 't' } },
      { input: { id: '8', op: '~own', to: ':~own', fr: 't' } },
      { output: { id: '8', re: 6, ty: 'Integer', to: 't', fr: ':~own' } },
    );
  });

  it('is unhandled at a function never handed out, or an address nothing answers', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'given', fr: 't' } },
      { output: { id: '1', re: '#<:~A:~h>', ty: ['%f', { re: ['Integer'], writes: false }], to: 't' } },
      { input: { id: '2', op: '~k', to: ':~A:~k', fr: 't' } },
      { output: { id: '2', ex: { '~k': 'unhandled' }, to: 't', fr: ':~A:~k' } },
      { input: { id: '3', op: 'boxed', fr: 't' } },
      { output: { id: '3', re: '#<:~Box:1:mk:@0>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }, { args: ['Anything'], re: ['Integer'], writes: false }], to: 't' } },
      { input: { id: '4', op: { '@0': 5 }, ty: 'Integer', to: ':~Box:1:nope:@0', fr: 't' } },
      { output: { id: '4', ex: { '@0': 'unhandled' }, to: 't', fr: ':~Box:1:nope:@0' } },
    );
  });

  // Called there, each replies as it would to a caller in the file: its value tagged, and a writer
  // its actor's own address, typed \`*\`.
  it("replies a capturing lambda's value with its tag, and a handed-out writer's self as its actor", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'capped', fr: 't' } },
      { output: expect.objectContaining({ id: '1', re: '#<:~Cap:1:cap:@0>', to: 't' }) },
      { input: { id: '2', op: { '@0': 5 }, ty: 'Integer', to: ':~Cap:1:cap:@0', fr: 't' } },
      { output: { id: '2', re: 6, ty: 'Integer', to: 't', fr: ':~Cap:1:cap:@0' } },
      { input: { id: '3', op: 'giveInc', fr: 't' } },
      { output: expect.objectContaining({ id: '3', re: '#<:~A:~inc!>', to: 't' }) },
      { input: { id: '4', op: '~inc!', to: ':~A:~inc!', fr: 't' } },
      { output: { id: '4', re: '#<:~A>', ty: '*', to: 't', fr: ':~A:~inc!' } },
    );
  });

  // An instance's, its address tagged as the instance, as its own writer asked directly replies.
  it("replies an instance's handed-out writer's self as the instance", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'gave', fr: 't' } },
      { output: { id: '1', re: '#<:~Cap:1:~inc!>', ty: ['%f', { re: [], writes: true }], to: 't' } },
      { input: { id: '2', op: '~inc!', to: ':~Cap:1:~inc!', fr: 't' } },
      { output: { id: '2', re: '#<:~Cap:1>', ty: ':~Cap', to: 't', fr: ':~Cap:1:~inc!' } },
      { input: { id: '3', op: 'count', fr: 't' } },
      { output: { id: '3', re: 1, ty: 'Integer', to: 't' } },
    );
  });
});
