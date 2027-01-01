import { createActor, expectActorBehavior } from '../helpers.js';

// Every actor is extensible for now, so a class's doc lists what an extender may use
// and override beside its public members: protected functions (`~h (…) -> (…)`) and
// protected cells (`~count *Integer`; `&` for one that isn't `*`), in its class block's
// `^ { … }` and in its instances' `*{ … }`, composite. A child block's override table
// is computed from its parent's doc, and is what its `$extend` carries.
// See notes/wire-extend-and-as-2026-11-20.md ("The extension doc", "$extend").

// A child of a parent block in another file, alone: the parent's side is the test's.
// Its block's `$extend` carries the parent's names it overrides or redeclares, in the
// parent's terms; a block that extends it is registered `as` that block.
const DOC = {
  ':A': {
    public: {
      $new: ['=f', { re: ['&', ':A'], writes: false }],
      total: ['=f', { re: 'Integer', writes: false }],
      f: ['=f', { re: 'Integer', writes: false }],
    },
    protected: {
      '~count': ['=f', { re: 'Integer', writes: false }],
      '~h': ['=f', { args: 'Integer', re: 'Integer', writes: false }],
      '~k': ['=f', { re: 'Integer', writes: false }],
    },
    ':total': {
      public: { $get: ['=f', { re: 'Integer', writes: false }], $set: ['=f', { args: 'Integer', writes: true }] },
    },
    ':~count': {
      public: { $get: ['=f', { re: 'Integer', writes: false }], $set: ['=f', { args: 'Integer', writes: true }] },
    },
    instance: {},
  },
};
const child = `
  use :A = "svc"
  @B = A ^ {
    count *Integer = 20
    @total *Integer = 5
    h = (x Integer) -> x + 1
    @f = () -> 3
    @g = { x Integer = h(count) + k(); return x }
  }
  @C = @B ^ {
    k = () -> 9
  }
`;

describe('the override table, as the child sends it', () => {
  it("names the parent's names a block overrides or redeclares, and registers a block extending it", async () => {
    await createActor(child, {
      compileOptions: { remotes: [{ path: 'svc', service: DOC }] },
      expects: [
        { output: { id: '1', op: { $extend: { block: ['total', 'f', '~count', '~h'] } }, ty: { block: ['=t', 'List', ['Text', 'Text', 'Text', 'Text']] }, to: 'svc:A', fr: ':B' } },
        { input: { id: '1', re: [], to: ':B', fr: 'svc:A' } },
        { output: { id: '2', op: { $extend: { block: ['total', 'f', '~count', '~h', '~k'] } }, ty: { block: ['=t', 'List', ['Text', 'Text', 'Text', 'Text', 'Text']] }, as: ':C', to: 'svc:A', fr: ':B' } },
        { input: { id: '2', re: [], to: ':B', fr: 'svc:A' } },
      ],
    });
  });

  it("a function both blocks hold runs here, with the lower block's override", async () => {
    const actor = await createActor(child, {
      compileOptions: { remotes: [{ path: 'svc', service: DOC }] },
      expects: [
        { output: { id: '1', op: { $extend: { block: ['total', 'f', '~count', '~h'] } }, ty: { block: ['=t', 'List', ['Text', 'Text', 'Text', 'Text']] }, to: 'svc:A', fr: ':B' } },
        { input: { id: '1', re: [], to: ':B', fr: 'svc:A' } },
        { output: { id: '2', op: { $extend: { block: ['total', 'f', '~count', '~h', '~k'] } }, ty: { block: ['=t', 'List', ['Text', 'Text', 'Text', 'Text', 'Text']] }, as: ':C', to: 'svc:A', fr: ':B' } },
        { input: { id: '2', re: [], to: ':B', fr: 'svc:A' } },
      ],
    });
    await expectActorBehavior(actor,
      { input: { id: '3', op: 'g', to: ':C', fr: 'c' } },
      { output: { id: '3', re: 30, ty: 'Integer', to: 'c', fr: ':C' } },
    );
  });
});

