import { createActor, expectActorBehavior } from '../helpers.js';

// While a function's body is evaluated to answer a `$sub`, each read it makes goes out as a
// `$sub` to what it reads, with its args. Its first reply is the read's value; each later one
// evaluates the body again, for that subscription, and publishes the result. The reads of the
// new evaluation are compared with the last, each by its `to`, op and args: one read both times
// is kept and nothing is sent, one read only before is sent `$unsub`, a new one `$sub`. A plain
// call sends plain reads. notes/reactive-reads-2026-12-04.md.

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

  @keys *List[Integer] = [1, 2]
  @setKeys. = (ks List[Integer]) -> { @keys <- ks }

  @one = {
    v Integer = Svc.s.get()
    return v
  }

  @two = {
    a Integer = Svc.s.get()
    b Integer = Svc.s.n()
    return a + b
  }

  @many = {
    xs List[Integer] = List.map(@keys, (k Integer) -> Svc.s.add(k, by: 10))
    return xs
  }

  @scaled = (p: Integer) -> {
    v Integer = Svc.s.add(p, by: 0)
    return v
  }

  Box = *(start Integer) -> {
    @n *Integer = start
    @put. = (v Integer) -> { @n <- v }
    @putIf. = (v Integer) -> {
      if v != @n { @n <- v }
    }
    @get = { @n }
  }
  boxA = Box(1)
  boxB = Box(10)
  boxes List[Box] = [boxA, boxB]

  @held = {
    a Integer = boxA.get()
    c = List.at(boxes, 1) as Box
    b Integer = c.get()
    return a + b
  }
  @pick = (i: Integer) -> {
    if i < 0 { return 0 }
    c = List.at(boxes, i) as Box
    r Integer = c.get()
    return r
  }
  @putA. = (v Integer) -> { boxA.put(v)... }
  @putB. = (v Integer) -> { boxB.put(v)... }
  @putAIf. = (v Integer) -> { boxA.putIf(v)... }

  @Q = actor {
    @sum = {
      a Integer = Svc.s.get()
      return a + 1
    }
  }
`;

describe('a read made answering a $sub', () => {
  it('a plain call sends plain reads', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 'x', op: 'one', from: 'c' } },
      { output: { id: '1', op: 'get', to: './svc:s', from: ':one' } },
      { input: { id: '1', re: [7], ty: ['Integer'], from: './svc:s' } },
      { output: { id: 'x', re: [7], ty: ['Integer'], to: 'c' } },
    );
  });

  it('goes out as a $sub; its first reply is the value, and each later one is published', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 's', op: '$sub', to: ':one', from: 'c' } },
      { output: { id: '1', op: '$sub', to: './svc:s:get', from: ':one' } },
      { input: { id: '1', re: [7], ty: ['Integer'], from: './svc:s:get' } },
      { output: { id: 's', re: [7], ty: ['Integer'], to: 'c', from: ':one' } },
      { input: { id: '1', re: [8], ty: ['Integer'], from: './svc:s:get' } },
      { output: { id: 's', re: [8], ty: ['Integer'], to: 'c', from: ':one' } },
    );
  });

  it('a subscriber that leaves ends what its subscription opened', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 's', op: '$sub', to: ':two', from: 'c' } },
      { output: { id: '1', op: '$sub', to: './svc:s:get', from: ':two' } },
      { input: { id: '1', re: [1], ty: ['Integer'], from: './svc:s:get' } },
      { output: { id: '2', op: '$sub', to: './svc:s:n', from: ':two' } },
      { input: { id: '2', re: [10], ty: ['Integer'], from: './svc:s:n' } },
      { output: { id: 's', re: [11], ty: ['Integer'], to: 'c', from: ':two' } },
      { input: { id: 's', op: '$unsub', to: ':two', from: 'c' } },
      { output: { id: '1', op: '$unsub', to: './svc:s:get', from: ':two' } },
      { output: { id: '2', op: '$unsub', to: './svc:s:n', from: ':two' } },
    );
  });

  it('as a cell changes, a read made both times is kept, one that leaves is ended, one that joins is sent', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 's', op: '$sub', to: ':many', from: 'c' } },
      { output: { id: '1', op: [[1, { by: 10 }], '$sub'], ty: [['Integer', { by: 'Integer' }]], to: './svc:s:add', from: ':many:@0' } },
      { input: { id: '1', re: [11], ty: ['Integer'], from: './svc:s:add' } },
      { output: { id: '2', op: [[2, { by: 10 }], '$sub'], ty: [['Integer', { by: 'Integer' }]], to: './svc:s:add', from: ':many:@0' } },
      { input: { id: '2', re: [12], ty: ['Integer'], from: './svc:s:add' } },
      { output: { id: 's', re: [[11, 12]], ty: [['%t', 'List', ['Integer']]], to: 'c', from: ':many' } },
      { input: { op: [[[2, 3]], 'setKeys.'], ty: [[['%t', 'List', ['Integer']]]], from: 'c' } },
      { output: { id: '4', op: [[3, { by: 10 }], '$sub'], ty: [['Integer', { by: 'Integer' }]], to: './svc:s:add', from: ':many:@0' } },
      { input: { id: '4', re: [13], ty: ['Integer'], from: './svc:s:add' } },
      { output: { id: 's', re: [[12, 13]], ty: [['%t', 'List', ['Integer']]], to: 'c', from: ':many' } },
      { output: { id: '1', op: '$unsub', to: './svc:s:add', from: ':many:@0' } },
    );
  });

  it('two subscribers with different args have each their own', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 'a', op: [[{ p: 1 }], '$sub'], ty: [[{ p: 'Integer' }]], to: ':scaled', from: 'c' } },
      { output: { id: '1', op: [[1, { by: 0 }], '$sub'], ty: [['Integer', { by: 'Integer' }]], to: './svc:s:add', from: ':scaled' } },
      { input: { id: '1', re: [1], ty: ['Integer'], from: './svc:s:add' } },
      { output: { id: 'a', re: [1], ty: ['Integer'], to: 'c', from: ':scaled' } },
      { input: { id: 'b', op: [[{ p: 2 }], '$sub'], ty: [[{ p: 'Integer' }]], to: ':scaled', from: 'c' } },
      { output: { id: '2', op: [[2, { by: 0 }], '$sub'], ty: [['Integer', { by: 'Integer' }]], to: './svc:s:add', from: ':scaled' } },
      { input: { id: '2', re: [2], ty: ['Integer'], from: './svc:s:add' } },
      { output: { id: 'b', re: [2], ty: ['Integer'], to: 'c', from: ':scaled' } },
      { input: { id: '2', re: [20], ty: ['Integer'], from: './svc:s:add' } },
      { output: { id: 'b', re: [20], ty: ['Integer'], to: 'c', from: ':scaled' } },
      { input: { id: 'a', op: '$unsub', to: ':scaled', from: 'c' } },
      { output: { id: '1', op: '$unsub', to: './svc:s:add', from: ':scaled' } },
      { input: { id: '2', re: [21], ty: ['Integer'], from: './svc:s:add' } },
      { output: { id: 'b', re: [21], ty: ['Integer'], to: 'c', from: ':scaled' } },
    );
  });

  it("an actor's own function reads as a file's does", async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 's', op: '$sub', to: ':Q:sum', from: 'c' } },
      { output: { id: '1', op: '$sub', to: './svc:s:get', from: ':Q:sum' } },
      { input: { id: '1', re: [1], ty: ['Integer'], to: ':Q:sum', from: './svc:s:get' } },
      { output: { id: 's', re: [2], ty: ['Integer'], to: 'c', from: ':Q:sum' } },
      { input: { id: '1', re: [4], ty: ['Integer'], to: ':Q:sum', from: './svc:s:get' } },
      { output: { id: 's', re: [5], ty: ['Integer'], to: 'c', from: ':Q:sum' } },
      { input: { id: 's', op: '$unsub', to: ':Q:sum', from: 'c' } },
      { output: { id: '1', op: '$unsub', to: './svc:s:get', from: ':Q:sum' } },
    );
  });

  // Box is built twice, so its instances are held, not flattened into the actor.
  it('a read on an instance we hold, by name or from a List, is a $sub to it', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 's', op: '$sub', to: ':held', from: 'c' } },
      { output: { id: 's', re: [11], ty: ['Integer'], to: 'c', from: ':held' } },
      { input: { op: [[5], 'putA.'], ty: [['Integer']], from: 'c' } },
      { output: { id: 's', re: [15], ty: ['Integer'], to: 'c', from: ':held' } },
      { input: { op: [[20], 'putB.'], ty: [['Integer']], from: 'c' } },
      { output: { id: 's', re: [25], ty: ['Integer'], to: 'c', from: ':held' } },
      { input: { id: 's', op: '$unsub', to: ':held', from: 'c' } },
      { input: { op: [[7], 'putA.'], ty: [['Integer']], from: 'c' } },
      { input: { id: 'x', op: 'held', from: 'c' } },
      { output: { id: 'x', re: [27], ty: ['Integer'], to: 'c' } },
    );
  });

  it('an instance\'s write in a branch publishes to a read on it', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 's', op: '$sub', to: ':held', from: 'c' } },
      { output: { id: 's', re: [11], ty: ['Integer'], to: 'c', from: ':held' } },
      { input: { op: [[5], 'putAIf.'], ty: [['Integer']], from: 'c' } },
      { output: { id: 's', re: [15], ty: ['Integer'], to: 'c', from: ':held' } },
    );
  });

  it('a function that returns early reads for its subscription too', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 's', op: [[{ i: 1 }], '$sub'], ty: [[{ i: 'Integer' }]], to: ':pick', from: 'c' } },
      { output: { id: 's', re: [10], ty: ['Integer'], to: 'c', from: ':pick' } },
      { input: { op: [[5], 'putA.'], ty: [['Integer']], from: 'c' } },
      { input: { op: [[20], 'putB.'], ty: [['Integer']], from: 'c' } },
      { output: { id: 's', re: [20], ty: ['Integer'], to: 'c', from: ':pick' } },
    );
  });

  // Turns are open: a dependency can publish while the body waits on another's first reply.
  // The evaluation goes on with what it read; when it ends, the body is evaluated once more.
  it('a dependency that publishes while the body is evaluated is evaluated once more after', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 's', op: '$sub', to: ':two', from: 'c' } },
      { output: { id: '1', op: '$sub', to: './svc:s:get', from: ':two' } },
      { input: { id: '1', re: [1], ty: ['Integer'], from: './svc:s:get' } },
      { output: { id: '2', op: '$sub', to: './svc:s:n', from: ':two' } },
      { input: { id: '1', re: [5], ty: ['Integer'], from: './svc:s:get' } },
      { input: { id: '2', re: [10], ty: ['Integer'], from: './svc:s:n' } },
      { output: { id: 's', re: [11], ty: ['Integer'], to: 'c', from: ':two' } },
      { output: { id: 's', re: [15], ty: ['Integer'], to: 'c', from: ':two' } },
    );
  });

  // What it opened is ended when the evaluation ends; a read it makes after the subscriber
  // has left goes out plain, so nothing is opened that would need ending.
  it('a subscriber that leaves while the body is evaluated is published nothing', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 's', op: '$sub', to: ':two', from: 'c' } },
      { output: { id: '1', op: '$sub', to: './svc:s:get', from: ':two' } },
      { input: { id: 's', op: '$unsub', to: ':two', from: 'c' } },
      { input: { id: '1', re: [1], ty: ['Integer'], from: './svc:s:get' } },
      { output: { id: '2', op: 'n', to: './svc:s', from: ':two' } },
      { input: { id: '2', re: [10], ty: ['Integer'], from: './svc:s' } },
      { output: { id: '1', op: '$unsub', to: './svc:s:get', from: ':two' } },
    );
  });
});
