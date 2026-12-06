import { compileSource, createActor, expectActorBehavior } from '../helpers.js';

// `once(expr)` and a function declared `-> once { … }`: the reads written inside go out as
// plain reads, whoever asked. A captured cell and a call are reads too, so a cell read only in
// `once` isn't followed, and a function whose body is `once { … }` refuses `$sub` and `$sub.`.
// notes/reactive-reads-2026-12-04.md.

const DOC = {
  ':s': {
    public: {
      n: [{ re: ['Integer'], writes: false }],
      get: [{ re: ['Integer'], writes: false }],
      add: [{ args: ['Integer', { by: 'Integer' }], re: ['Integer'], writes: false }],
    },
  },
};
const remotes = [{ path: './svc', service: DOC }];

const script = `
  use Svc = "./svc"

  total *Integer = 1
  rate *Integer = 2
  @setTotal. = (v Integer) -> { total <- v }
  @setRate. = (v Integer) -> { rate <- v }

  @scaled = { total * once(rate) }

  @pair = {
    a Integer = Svc.s.get()
    b Integer = once(Svc.s.n())
    return a + b
  }

  @fixed = (k Integer) -> once {
    v Integer = Svc.s.add(k, by: rate)
    return v
  }

  @viaFixed = {
    v Integer = @fixed(1)
    return v + total
  }

  @guarded = (k Integer) -> once {
    if k < 0 { return 0 }
    v Integer = Svc.s.get()
    return v
  }
  @afterGuarded = {
    g Integer = @guarded(0 - 1)
    a Integer = Svc.s.n()
    return g + a
  }

  #plain = (k Integer) -> once {
    v Integer = Svc.s.add(k, by: total)
    return v
  }
  @viaPrivate = {
    v Integer = #plain(1)
    return v
  }

  @keys *List[Integer] = [1, 2]
  @mapped = {
    xs List[Integer] = once(List.map(@keys, (k Integer) -> Svc.s.add(k, by: 10)))
    return xs
  }
`;

describe('once', () => {
  it('a cell read only in once is not followed: its writes publish nothing, the others\' read it as it is', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 's', op: '$sub', to: ':scaled', from: 'c' } },
      { output: { id: 's', re: [2], ty: ['Integer'], to: 'c', from: ':scaled' } },
      { input: { op: [[5], 'setRate.'], ty: [['Integer']], from: 'c' } },
      { input: { op: [[3], 'setTotal.'], ty: [['Integer']], from: 'c' } },
      { output: { id: 's', re: [15], ty: ['Integer'], to: 'c', from: ':scaled' } },
    );
  });

  it('a read in once goes out plain while one beside it goes out as a $sub', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 's', op: '$sub', to: ':pair', from: 'c' } },
      { output: { id: '1', op: '$sub', to: './svc:s:get', from: ':pair' } },
      { input: { id: '1', re: [1], ty: ['Integer'], from: './svc:s:get' } },
      { output: { id: '2', op: 'n', to: './svc:s', from: ':pair' } },
      { input: { id: '2', re: [10], ty: ['Integer'], from: './svc:s' } },
      { output: { id: 's', re: [11], ty: ['Integer'], to: 'c', from: ':pair' } },
      { input: { id: '1', re: [5], ty: ['Integer'], from: './svc:s:get' } },
      { output: { id: '4', op: 'n', to: './svc:s', from: ':pair' } },
      { input: { id: '4', re: [20], ty: ['Integer'], from: './svc:s' } },
      { output: { id: 's', re: [25], ty: ['Integer'], to: 'c', from: ':pair' } },
    );
  });

  it('a function declared -> once { … } refuses $sub', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 's', op: [[1], '$sub'], ty: [['Integer']], to: ':fixed', from: 'c' } },
      { output: { id: 's', ex: { $sub: 'unhandled' }, to: 'c', from: ':fixed' } },
    );
  });

  it('and $sub.', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 's', op: [[1], '$sub.'], ty: [['Integer']], to: ':fixed', from: 'c' } },
      { output: { id: 's', ex: { '$sub.': 'unhandled' }, to: 'c', from: ':fixed' } },
    );
  });

  it('called, it reads plainly, its cells as they are', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { op: [[5], 'setRate.'], ty: [['Integer']], from: 'c' } },
      { input: { id: 'x', op: [[1], 'fixed'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', op: [[1, { by: 5 }], 'add'], ty: [['Integer', { by: 'Integer' }]], to: './svc:s', from: ':fixed' } },
      { input: { id: '1', re: [6], ty: ['Integer'], from: './svc:s' } },
      { output: { id: 'x', re: [6], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a call to a once function from a subscribed one reads it plainly, and follows only its own cells', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 's', op: '$sub', to: ':viaFixed', from: 'c' } },
      { output: { id: '1', op: [[1, { by: 2 }], 'add'], ty: [['Integer', { by: 'Integer' }]], to: './svc:s', from: ':fixed' } },
      { input: { id: '1', re: [3], ty: ['Integer'], from: './svc:s' } },
      { output: { id: 's', re: [4], ty: ['Integer'], to: 'c', from: ':viaFixed' } },
      { input: { op: [[5], 'setRate.'], ty: [['Integer']], from: 'c' } },
      { input: { op: [[2], 'setTotal.'], ty: [['Integer']], from: 'c' } },
      { output: { id: '2', op: [[1, { by: 5 }], 'add'], ty: [['Integer', { by: 'Integer' }]], to: './svc:s', from: ':fixed' } },
      { input: { id: '2', re: [6], ty: ['Integer'], from: './svc:s' } },
      { output: { id: 's', re: [8], ty: ['Integer'], to: 'c', from: ':viaFixed' } },
    );
  });

  it('a once function that returns early gives the subscription back: the caller\'s next read is its', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 's', op: '$sub', to: ':afterGuarded', from: 'c' } },
      { output: { id: '1', op: '$sub', to: './svc:s:n', from: ':afterGuarded' } },
      { input: { id: '1', re: [10], ty: ['Integer'], from: './svc:s:n' } },
      { output: { id: 's', re: [10], ty: ['Integer'], to: 'c', from: ':afterGuarded' } },
    );
  });

  it('a private once function reads plainly, and a cell it reads isn\'t followed by its caller', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 's', op: '$sub', to: ':viaPrivate', from: 'c' } },
      { output: { id: '1', op: [[1, { by: 1 }], 'add'], ty: [['Integer', { by: 'Integer' }]], to: './svc:s', from: ':#plain' } },
      { input: { id: '1', re: [2], ty: ['Integer'], from: './svc:s' } },
      { output: { id: 's', re: [2], ty: ['Integer'], to: 'c', from: ':viaPrivate' } },
      { input: { op: [[5], 'setTotal.'], ty: [['Integer']], from: 'c' } },
      { input: { id: 'x', op: 'viaPrivate', from: 'c' } },
      { output: { id: '2', op: [[1, { by: 5 }], 'add'], ty: [['Integer', { by: 'Integer' }]], to: './svc:s', from: ':#plain' } },
    );
  });

  it('a lambda written in once reads plainly as part of it', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 's', op: '$sub', to: ':mapped', from: 'c' } },
      { output: { id: '1', op: [[1, { by: 10 }], 'add'], ty: [['Integer', { by: 'Integer' }]], to: './svc:s', from: ':mapped:@0' } },
      { input: { id: '1', re: [11], ty: ['Integer'], from: './svc:s' } },
      { output: { id: '2', op: [[2, { by: 10 }], 'add'], ty: [['Integer', { by: 'Integer' }]], to: './svc:s', from: ':mapped:@0' } },
      { input: { id: '2', re: [12], ty: ['Integer'], from: './svc:s' } },
      { output: { id: 's', re: [[11, 12]], ty: [['%t', 'List', ['Integer']]], to: 'c', from: ':mapped' } },
    );
  });
});

describe('once, as written', () => {
  it('is reserved', () => {
    expect(() => compileSource('once Integer = 1\n@f = { once }')).toThrow();
  });

  it('takes what it reads in parens', () => {
    expect(() => compileSource('n *Integer = 1\n@f = { once n }')).toThrow(/'once' takes what it reads in parens/);
  });
});
