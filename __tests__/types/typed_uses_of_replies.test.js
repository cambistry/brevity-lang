import { createActor, expectActorBehavior } from '../helpers.js';

// Another actor's reply at a typed use, as the bv board writes them (kanban/bv/__main__.bv,
// view/editor.bv): compared with a literal in a condition, in a handler and in a map's function,
// and as an if's branch beside a literal, bound typed.

const script = `
  use Carry = "/carry"
  @keyed = (k Text) -> {
    if Carry.keyed(k) == 1 { return "one" }
    "many"
  }
  @keyedEach = (ks List[Text]) -> List.map(ks) (k Text) -> { if (Carry.keyed(k) == 1) "one" else "many" }
  @saved! = (k Text) : Text -> {
    r Text = if (k == "") "unchanged" else Carry.save!(k)
    r
  }
`;
const remotes = [{ path: '/carry', service: {
  public: {
    keyed: [{ args: ['Text'], re: ['Integer'], writes: false }],
    'save!': [{ args: ['Text'], re: ['Text'], writes: true }],
  },
} }];

describe('typed uses of another actor\'s reply', () => {
  it('compared with a literal in a condition', async () => {
    await expectActorBehavior(await createActor(script, { compileOptions: { remotes } }),
      { input: { id: '9', op: [['j'], 'keyed'], ty: 'Text', from: 'c' } },
      { output: expect.objectContaining({ id: '1', op: [['j'], 'keyed'], to: '/carry' }) },
      { input: { id: '1', re: 1, ty: 'Integer' } },
      { output: { id: '9', re: 'one', ty: 'Text', to: 'c' } },
    );
  });

  it('compared with a literal in a map\'s function', async () => {
    await expectActorBehavior(await createActor(script, { compileOptions: { remotes } }),
      { input: { id: '9', op: [['j'], 'keyedEach'], ty: ['%t', 'List', 'Text'], from: 'c' } },
      { output: expect.objectContaining({ id: '1', op: [['j'], 'keyed'], to: '/carry' }) },
      { input: { id: '1', re: 1, ty: 'Integer' } },
      { output: { id: '9', re: 'one', ty: ['%t', 'List', 'Text'], to: 'c' } },
    );
  });

  it('an if\'s branch beside a literal, bound typed', async () => {
    await expectActorBehavior(await createActor(script, { compileOptions: { remotes } }),
      { input: { id: '9', op: [['t'], 'saved!'], ty: 'Text', from: 'c' } },
      { output: expect.objectContaining({ id: '1', op: [['t'], 'save!'], to: '/carry' }) },
      { input: { id: '1', re: 'ok', ty: 'Text' } },
      { output: { id: '9', re: 'ok', ty: 'Text', to: 'c' } },
    );
  });
});
