import { createActor, expectActorBehavior } from '../helpers.js';

// Another actor's reply at a typed use, as the bv board writes them (kanban/bv/__main__.bv,
// view/editor.bv): compared with a literal in a condition, in a handler and in a map's function,
// unbraced and braced, and in a lambda local; and as an if's branch beside a literal, bound typed.

const script = `
  use Carry = "/carry"
  @keyed = (k Text) -> {
    if Carry.keyed(k) == 1 { return "one" }
    "many"
  }
  @keyedEach = (ks List[Text]) -> List.map(ks) (k Text) -> { if (Carry.keyed(k) == 1) "one" else "many" }
  @keyedEachBare = (ks List[Text]) -> List.map(ks) (k Text) -> if (Carry.keyed(k) == 1) "one" else "many"
  @keyedLocal = (k Text) -> {
    w = () -> if (Carry.keyed(k) == 1) "one" else "many"
    w()
  }
  @saved! = (k Text) : Text -> {
    r Text = if (k == "") "unchanged" else Carry.save!(k)
    r
  }
`;
const remotes = [{ path: '/carry', service: {
  public: {
    keyed: ['=f', { args: 'Text', re: 'Integer', writes: false }],
    'save!': ['=f', { args: 'Text', re: 'Text', writes: true }],
  },
} }];

describe('typed uses of another actor\'s reply', () => {
  it('compared with a literal in a condition', async () => {
    await expectActorBehavior(await createActor(script, { compileOptions: { remotes } }),
      { input: { id: '9', op: { keyed: 'j' }, ty: 'Text', fr: 'c' } },
      { output: expect.objectContaining({ id: '1', op: { keyed: 'j' }, to: '/carry' }) },
      { input: { id: '1', re: 1, ty: 'Integer' } },
      { output: { id: '9', re: 'one', ty: 'Text', to: 'c' } },
    );
  });

  it('compared with a literal in a map\'s function', async () => {
    await expectActorBehavior(await createActor(script, { compileOptions: { remotes } }),
      { input: { id: '9', op: { keyedEach: 'j' }, ty: ['=t', 'List', 'Text'], fr: 'c' } },
      { output: expect.objectContaining({ id: '1', op: { keyed: 'j' }, to: '/carry' }) },
      { input: { id: '1', re: 1, ty: 'Integer' } },
      { output: { id: '9', re: 'one', ty: ['=t', 'List', 'Text'], to: 'c' } },
    );
  });

  it('compared with a literal in an unbraced map function, and in a lambda local', async () => {
    await expectActorBehavior(await createActor(script, { compileOptions: { remotes } }),
      { input: { id: '9', op: { keyedEachBare: 'j' }, ty: ['=t', 'List', 'Text'], fr: 'c' } },
      { output: expect.objectContaining({ id: '1', op: { keyed: 'j' }, to: '/carry' }) },
      { input: { id: '1', re: 1, ty: 'Integer' } },
      { output: { id: '9', re: 'one', ty: ['=t', 'List', 'Text'], to: 'c' } },
      { input: { id: '8', op: { keyedLocal: 'j' }, ty: 'Text', fr: 'c' } },
      { output: expect.objectContaining({ id: '2', op: { keyed: 'j' }, to: '/carry' }) },
      { input: { id: '2', re: 1, ty: 'Integer' } },
      { output: { id: '8', re: 'one', ty: 'Text', to: 'c' } },
    );
  });

  it('an if\'s branch beside a literal, bound typed', async () => {
    await expectActorBehavior(await createActor(script, { compileOptions: { remotes } }),
      { input: { id: '9', op: { 'saved!': 't' }, ty: 'Text', fr: 'c' } },
      { output: expect.objectContaining({ id: '1', op: { 'save!': 't' }, to: '/carry' }) },
      { input: { id: '1', re: 'ok', ty: 'Text' } },
      { output: { id: '9', re: 'ok', ty: 'Text', to: 'c' } },
    );
  });
});
