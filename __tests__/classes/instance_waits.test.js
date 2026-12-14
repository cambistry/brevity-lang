import { createActor, expectActorBehavior } from '../helpers.js';

// An instance's function waiting on another actor's reply: what reaches the actor meanwhile is
// served, and what that sets going (a subscription evaluated again on its update) runs once the
// instance is back.
const script = `
  use Store = "/store"
  Col = *(@name: Text) -> {
    @label = { Store.label(name) }
  }
  col = Col(name: "a")
  seen *Integer = 0
  @heard = { Store.count("a") }
  sub @heard, (n Integer) -> { seen <- n }
  @label = { col.label() }
  @seen = { seen }
`;
const remotes = [{ path: '/store', service: {
  public: {
    count: [{ args: ['Text'], re: ['Integer'], writes: false }],
    label: [{ args: ['Text'], re: ['Text'], writes: false }],
  },
} }];

describe('an instance waiting on another actor', () => {
  it('a subscription\'s update arriving while it waits runs once it\'s back', async () => {
    const actor = await createActor(script, { compileOptions: { remotes }, expects: [
      { output: { id: '2', op: [['a'], '$sub'], ty: 'Text', from: ':heard', to: '/store:count' } },
    ] });
    // The id each target gives a call's send: its reply names it.
    const [asked] = await expectActorBehavior(actor,
      { input: { id: '2', re: 1, ty: 'Integer', from: '/store:count', to: ':heard' } },
      { input: { id: '9', op: 'label', from: 'c' } },
      { output: { id: expect.any(String), op: [['a'], 'label'], ty: 'Text', from: ':~Col:1:label', to: '/store' } },
    );
    await expectActorBehavior(actor,
      { input: { id: '2', re: 5, ty: 'Integer', from: '/store:count', to: ':heard' } },
      { input: { id: asked.id, re: 'A', ty: 'Text', from: '/store', to: ':~Col:1:label' } },
      { output: { id: '9', re: 'A', ty: 'Text', to: 'c' } },
      { input: { id: '10', op: 'seen', from: 'c' } },
      { output: { id: '10', re: 5, ty: 'Integer', to: 'c' } },
    );
  });
});
