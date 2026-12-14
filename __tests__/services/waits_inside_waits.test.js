import { createActor, expectActorBehavior } from '../helpers.js';

// A call waiting on another actor serves what reaches it meanwhile: another call, which waits
// on a reply of its own. The first call's reply, arriving while the second waits, is the first
// call's, as the bv board's arranges nest (kanban/bv/model/board.bv).
const script = `
  use Store = "/store"
  got *List[Text] = []
  @fetch. = (k Text) -> {
    l Text = Store.label(k)
    got <- List.append(got, l)
  }
  @got = { got }
`;
const remotes = [{ path: '/store', service: {
  public: {
    label: [{ args: ['Text'], re: ['Text'], writes: false }],
  },
} }];

describe('a wait inside a wait', () => {
  it('the first call\'s reply, arriving while the second waits, is the first call\'s', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    // The id each target gives a call's send: its reply names it.
    const [first, second] = await expectActorBehavior(actor,
      { input: { id: '1', op: [['x'], 'fetch.'], ty: 'Text', from: 'c' } },
      { output: { id: expect.any(String), op: [['x'], 'label'], ty: 'Text', from: ':fetch.', to: '/store' } },
      { input: { id: '2', op: [['y'], 'fetch.'], ty: 'Text', from: 'c' } },
      { output: { id: expect.any(String), op: [['y'], 'label'], ty: 'Text', from: ':fetch.', to: '/store' } },
    );
    await expectActorBehavior(actor,
      { input: { id: first.id, re: 'X', ty: 'Text', from: '/store', to: ':fetch.' } },
      { input: { id: second.id, re: 'Y', ty: 'Text', from: '/store', to: ':fetch.' } },
      { input: { id: '3', op: 'got', from: 'c' } },
      { output: { id: '3', re: expect.arrayContaining(['X', 'Y']), ty: ['%t', 'List', ['Text', 'Text']], to: 'c' } },
    );
  });
});
