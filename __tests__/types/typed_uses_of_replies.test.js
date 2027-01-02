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
    keyed: [{ args: ['Text'], re: ['Integer'], writes: false }],
    'save!': [{ args: ['Text'], re: ['Text'], writes: true }],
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
      { input: { id: '9', op: { keyedEach: 'j' }, ty: ['%t', 'List', 'Text'], fr: 'c' } },
      { output: expect.objectContaining({ id: '1', op: { keyed: 'j' }, to: '/carry' }) },
      { input: { id: '1', re: 1, ty: 'Integer' } },
      { output: { id: '9', re: 'one', ty: ['%t', 'List', 'Text'], to: 'c' } },
    );
  });

  it('compared with a literal in an unbraced map function, and in a lambda local', async () => {
    await expectActorBehavior(await createActor(script, { compileOptions: { remotes } }),
      { input: { id: '9', op: { keyedEachBare: 'j' }, ty: ['%t', 'List', 'Text'], fr: 'c' } },
      { output: expect.objectContaining({ id: '1', op: { keyed: 'j' }, to: '/carry' }) },
      { input: { id: '1', re: 1, ty: 'Integer' } },
      { output: { id: '9', re: 'one', ty: ['%t', 'List', 'Text'], to: 'c' } },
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

// A call of an overloaded op takes the reply of the profile its args reach, as a call of an own
// overload does: one value alone, or bound typed; the other profile's two, spread; and the op
// destructured from its use, called.
const overloaded = `
  use S = "/s"
  use :f = "/s"
  @one = (n Integer) -> S.f(n)
  @member = (n Integer) -> f(n)
  @bound = (n Integer) -> {
    v Integer = S.f(n)
    return v + 1
  }
  @two = (a Text) -> ...S.f(a, "b")
`;
const overloadedDoc = [{ path: '/s', service: {
  public: {
    f: [{ args: ['Integer'], re: ['Integer'], writes: false }, { args: ['Text', 'Text'], re: ['Text', 'Integer'], writes: false }],
  },
} }];

describe('another actor\'s overloaded op, by the profile its args reach', () => {
  it('one value, alone and bound typed; two, spread; the destructured op', async () => {
    await expectActorBehavior(await createActor(overloaded, { compileOptions: { remotes: overloadedDoc } }),
      { input: { id: '9', op: { one: 4 }, ty: 'Integer', fr: 'c' } },
      { output: expect.objectContaining({ id: '1', op: { f: 4 }, to: '/s' }) },
      { input: { id: '1', re: 5, ty: 'Integer' } },
      { output: { id: '9', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '8', op: { bound: 4 }, ty: 'Integer', fr: 'c' } },
      { output: expect.objectContaining({ id: '2', op: { f: 4 }, to: '/s' }) },
      { input: { id: '2', re: 5, ty: 'Integer' } },
      { output: { id: '8', re: 6, ty: 'Integer', to: 'c' } },
      { input: { id: '7', op: { two: 'a' }, ty: 'Text', fr: 'c' } },
      { output: expect.objectContaining({ id: '3', op: { f: ['a', 'b'] }, to: '/s' }) },
      { input: { id: '3', re: ['a', 2], ty: ['Text', 'Integer'] } },
      { output: { id: '7', re: ['a', 2], ty: ['Text', 'Integer'], to: 'c' } },
      { input: { id: '6', op: { member: 4 }, ty: 'Integer', fr: 'c' } },
      { output: expect.objectContaining({ id: '4', op: { f: 4 }, to: '/s' }) },
      { input: { id: '4', re: 5, ty: 'Integer' } },
      { output: { id: '6', re: 5, ty: 'Integer', to: 'c' } },
    );
  });
});
