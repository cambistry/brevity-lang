import { expectBehavior } from '../helpers.js';

// A function value held as Anything goes out as itself, its address under its own `%f` tag: one
// another actor hands out, and one sent in.
describe('a function value held as Anything', () => {
  const script = `
    A = actor {
      h = () : Integer -> { 5 }
      @give = { return &h }
    }
    idA = (a Anything) -> a
    @fromA = { return idA(A.give()) }
    @inbound = (a Anything) -> a
  `;

  it("is another actor's, its tag", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'fromA', fr: 'c' } },
      { output: { id: '1', re: '#<:~A:~h>', ty: ['%f', { re: ['Integer'], writes: false }], to: 'c' } });
  });

  it('is one sent in, its tag', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { inbound: '#<other:f>' }, ty: ['%f', { args: [], re: ['Integer'], writes: false }], fr: 'c' } },
      { output: { id: '1', re: '#<other:f>', ty: ['%f', { args: [], re: ['Integer'], writes: false }], to: 'c' } });
  });
});
