import { createActor, expectActorBehavior } from '../helpers.js';

// A call on a dependency's reply that is an actor (one of its classes' instances), chained where it
// stands: the reply waited for, the call sent to the actor it is, as when it's bound first.
const remotes = [
  { path: './doc', service: {
    public: { body: ['=f', { re: ['&', ':El'], writes: false }] },
    ':El': {
      public: { $new: ['=f', { re: ['&', ':El'], writes: false }] },
      instance: { public: { inner_html: ['=f', { re: 'Text', writes: false }] } },
    },
  } },
];

describe("a chained call on a dependency's reply that is an actor", () => {
  const script = `
    use Doc = "./doc"
    @chained = { return Doc.body().inner_html() }
    @bound = {
      b = Doc.body()
      return b.inner_html()
    }
  `;
  const compileOptions = { remotes };

  it('reaches the actor, chained and bound', async () => {
    const actor = await createActor(script, { compileOptions });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'chained', fr: 'c' } },
      { output: expect.objectContaining({ op: 'body', to: './doc' }) },
      { input: { id: '1', re: '#<./doc:El:1>', ty: './doc:El', fr: './doc' } },
      { output: expect.objectContaining({ op: 'inner_html', to: './doc:El:1' }) },
      { input: { id: '2', re: 'Hello', ty: 'Text', fr: './doc:El:1' } },
      { output: { id: 'x', re: 'Hello', ty: 'Text', to: 'c' } },
      { input: { id: 'y', op: 'bound', fr: 'c' } },
      { output: expect.objectContaining({ op: 'body', to: './doc' }) },
      { input: { id: '3', re: '#<./doc:El:2>', ty: './doc:El', fr: './doc' } },
      { output: expect.objectContaining({ op: 'inner_html', to: './doc:El:2' }) },
      { input: { id: '4', re: 'Hello', ty: 'Text', fr: './doc:El:2' } },
      { output: { id: 'y', re: 'Hello', ty: 'Text', to: 'c' } },
    );
  });
});
