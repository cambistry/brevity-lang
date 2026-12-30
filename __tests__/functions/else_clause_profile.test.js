import { expectBehavior } from '../helpers.js';

// An `else` clause takes any args, of any number, or none: in a function's tag its profile's args
// are a run of Anything (`['%many', 'Anything']`), and a call through the value reaches it with
// two args, or none, typed by its reply.
describe("an else clause's profile", () => {
  const script = `
    k = (0 -> 0, else -> 1)
    @ref = () -> &k
    @many = { h = &k; return h("a", 1) }
    @none = { h = &k; return h() }
    @one = { h = &k; return h(0) }
  `;

  it('is a run of Anything, and a call through the value fits it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'ref', fr: 'c' } },
      { output: { id: '1', re: '#<:~k>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }, { args: [['%many', 'Anything']], re: ['Integer'], writes: false }], to: 'c' } },
      { input: { id: '2', op: 'many', fr: 'c' } },
      { output: { id: '2', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'none', fr: 'c' } },
      { output: { id: '3', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'one', fr: 'c' } },
      { output: { id: '4', re: 0, ty: 'Integer', to: 'c' } });
  });
});
