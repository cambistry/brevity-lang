import { createActor, expectActorBehavior } from '../helpers.js';

// A subscription to a function that reads another actor through an instance it holds hears that
// read's replies, its first and each later one, as one reading the actor directly does.
const script = `
  use Store = "/store"
  Col = (@name: Text) -> *{
    @size = { Store.count(name) }
  }
  col = Col(name: "a")
  seen *Integer = 0
  @heard = { col.size() }
  sub @heard, (n Integer) -> { seen <- n }
  @seen = { seen }
`;
const remotes = [{ path: '/store', service: {
  public: {
    count: ['=f', { args: 'Text', re: 'Integer', writes: false }],
  },
} }];

describe('a subscription through an instance\'s read of another actor', () => {
  it('hears the read\'s first reply and a later one', async () => {
    const actor = await createActor(script, { compileOptions: { remotes }, expects: [
      { output: { id: expect.any(String), op: { $sub: 'a' }, ty: 'Text', fr: ':~Col:1:size', to: '/store:count' } },
    ] });
    // The id each target gives the instance's `$sub`: its replies name it.
    const asked = actor.posts[0];
    await expectActorBehavior(actor,
      { input: { id: asked.id, re: 1, ty: 'Integer', fr: '/store:count', to: ':~Col:1:size' } },
      { input: { id: '9', op: 'seen', fr: 'c' } },
      { output: { id: '9', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: asked.id, re: 5, ty: 'Integer', fr: '/store:count', to: ':~Col:1:size' } },
      { input: { id: '10', op: 'seen', fr: 'c' } },
      { output: { id: '10', re: 5, ty: 'Integer', to: 'c' } },
    );
  });
});
