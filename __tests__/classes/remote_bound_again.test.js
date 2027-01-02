import { createActor, expectActorBehavior } from '../helpers.js';

// An actor made at file level and bound again by another name, at file level or in a body: a call
// on that name is sent as a call on the name it was bound from is, from where it's made, and its
// reply answers the call.
const script = `
  use Service = "/service"
  s = Service()
  held Service = s
  @n = { held.n() }
  @local = {
    h Service = s
    return h.n()
  }
  @direct = { s.n() }
`;
const remotes = [{ path: '/service', params: '()', service: { public: { n: [{ re: ['Integer'], writes: false }] } } }];

describe('a remote actor bound again', () => {
  it('is called as the name it was bound from is', async () => {
    const actor = await createActor(script, { compileOptions: { remotes }, expects: [
      { output: { id: '1', op: '$new', to: '/service' } },
    ] });
    await expectActorBehavior(actor,
      { input: { id: '1', re: '#</service:1>', ty: '/service', fr: '/service' } },
      { input: { id: '9', op: 'n', fr: 'c' } },
      { output: { id: '2', op: 'n', fr: ':n', to: '/service:1' } },
      { input: { id: '2', re: 7, ty: 'Integer', to: ':n', fr: '/service:1' } },
      { output: { id: '9', re: 7, ty: 'Integer', to: 'c' } },
      { input: { id: '10', op: 'local', fr: 'c' } },
      { output: { id: '3', op: 'n', fr: ':local', to: '/service:1' } },
      { input: { id: '3', re: 8, ty: 'Integer', to: ':local', fr: '/service:1' } },
      { output: { id: '10', re: 8, ty: 'Integer', to: 'c' } },
      { input: { id: '11', op: 'direct', fr: 'c' } },
      { output: { id: '4', op: 'n', fr: ':direct', to: '/service:1' } },
      { input: { id: '4', re: 9, ty: 'Integer', to: ':direct', fr: '/service:1' } },
      { output: { id: '11', re: 9, ty: 'Integer', to: 'c' } },
    );
  });
});
