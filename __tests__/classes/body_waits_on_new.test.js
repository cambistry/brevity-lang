import { createActor, expectActorBehavior } from '../helpers.js';

// A body waiting on the actor it makes (`s = Service()`, which its `sub` reads) takes only the
// reply as what it made, though a request that reaches it meanwhile has the id its `$new` went
// with: a request's id is its sender's. The subscription goes to the actor replied, and the
// request is handled too.
const script = `
  use Service = "/service"
  pokes *Integer = 0
  s = Service()
  last *Integer = 0
  sub s.n, (v Integer) -> { last <- v }
  @poke. = { pokes <- pokes + 1 }
  @seen = { last + pokes * 10 }
`;
const remotes = [{ path: '/service', params: '()', service: { public: { n: ['=f', { re: 'Integer', writes: false }] } } }];

describe('a body waiting on the actor it makes', () => {
  it('takes only the reply, though a request has its id', async () => {
    const actor = await createActor(script, { compileOptions: { remotes }, expects: [
      { output: { id: '1', op: '$new', to: '/service' } },
    ] });
    const [subbed] = await expectActorBehavior(actor,
      { input: { id: '1', op: 'poke.', fr: 'c' } },
      { input: { id: '1', re: '#</service:1>', ty: '/service', fr: '/service' } },
      { output: { id: expect.any(String), op: '$sub', to: '/service:1:n' } },
    );
    await expectActorBehavior(actor,
      { input: { id: subbed.id, re: 3, ty: 'Integer', fr: '/service:1:n' } },
      { input: { id: '2', op: 'seen', fr: 'c' } },
      { output: { id: '2', re: 13, ty: 'Integer', to: 'c' } },
    );
  });
});
