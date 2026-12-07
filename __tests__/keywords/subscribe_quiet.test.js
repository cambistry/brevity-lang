import { createActor, expectActorBehavior, compileSource } from '../helpers.js';

// `$sub.` is `$sub` with nothing back now: its first reply is the first change. A subject
// with a value answers both. `sub... subject, fn` sends it, a space after the ellipsis; in parens
// the ellipsis follows them, `sub(subject, fn)...`.
// notes/sub-quiet-2026-12-05.md.

const DOC = {
  ':s': { public: { get: [{ re: ['Integer'], writes: false }] } },
};
const remotes = [{ path: './svc', service: DOC }];

const script = `
  use Svc = "./svc"

  @val *Integer = 0

  @one = {
    v Integer = Svc.s.get()
    return v
  }

  C = * { @val *Integer = 0 }
  c = C()
  @last *Integer = -1
  @firsts *Integer = 0

  @watch. = { sub... c.val, (v) -> { @last <- v } }
  @watchGrouped. = { sub... (c.val), (v) -> { @last <- v } }
  @watchTrailing. = { sub(c.val, (v) -> { @last <- v })... }
  @watchBlock. = { sub(c.val) (v) -> { @last <- v }... }
  @watchOwn. = { sub... @val, () -> { @firsts <- @firsts + 1 } }
  @setC. = (n Integer) -> { c.val <- n }
`;

describe('$sub. to a cell', () => {
  it('sends nothing now, then each change under its id', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: '9', op: '$sub.', to: ':val', from: 'c' } },
      { input: { op: [[7], '$set.'], to: ':val', ty: [['Integer']], from: 'c' } },
      { output: { id: '9', ty: ['Integer'], re: [7], to: 'c', from: ':val' } },
      { input: { op: [[8], '$set.'], to: ':val', ty: [['Integer']], from: 'c' } },
      { output: { id: '9', ty: ['Integer'], re: [8], to: 'c', from: ':val' } },
    );
  });

  it('ends on $unsub, as a $sub does', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: '9', op: '$sub.', to: ':val', from: 'c' } },
      { input: { id: '9', op: '$unsub', to: ':val', from: 'c' } },
      { input: { id: '2', op: '$sub', to: ':val', from: 'd' } },
      { output: { id: '2', ty: ['Integer'], re: [0], to: 'd', from: ':val' } },
      { input: { op: [[5], '$set.'], to: ':val', ty: [['Integer']], from: 'c' } },
      { output: { id: '2', ty: ['Integer'], re: [5], to: 'd', from: ':val' } },
    );
  });
});

describe('$sub. to a function', () => {
  it('evaluates it now for what it reads, and sends only what changes', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 's', op: '$sub.', to: ':one', from: 'c' } },
      { output: { id: '1', op: '$sub', to: './svc:s:get', from: ':one' } },
      { input: { id: '1', re: [7], ty: ['Integer'], from: './svc:s:get' } },
      { input: { id: '1', re: [8], ty: ['Integer'], from: './svc:s:get' } },
      { output: { id: 's', re: [8], ty: ['Integer'], to: 'c', from: ':one' } },
    );
  });
});

describe('sub...', () => {
  it('runs its handler on the first change, not now', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { op: 'watch.', from: 'c' } },
      { input: { id: 'a', op: 'last', from: 'c' } },
      { output: { id: 'a', re: [-1], ty: ['Integer'], to: 'c' } },
      { input: { op: [[4], 'setC.'], ty: [['Integer']], from: 'c' } },
      { input: { id: 'b', op: 'last', from: 'c' } },
      { output: { id: 'b', re: [4], ty: ['Integer'], to: 'c' } },
    );
  });

  it('takes its subject in parens of its own', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { op: 'watchGrouped.', from: 'c' } },
      { input: { id: 'a', op: 'last', from: 'c' } },
      { output: { id: 'a', re: [-1], ty: ['Integer'], to: 'c' } },
      { input: { op: [[6], 'setC.'], ty: [['Integer']], from: 'c' } },
      { input: { id: 'b', op: 'last', from: 'c' } },
      { output: { id: 'b', re: [6], ty: ['Integer'], to: 'c' } },
    );
  });

  it('takes the call form with the ellipsis after its parens: nothing now, then each change', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { op: 'watchTrailing.', from: 'c' } },
      { input: { id: 'a', op: 'last', from: 'c' } },
      { output: { id: 'a', re: [-1], ty: ['Integer'], to: 'c' } },
      { input: { op: [[6], 'setC.'], ty: [['Integer']], from: 'c' } },
      { input: { id: 'b', op: 'last', from: 'c' } },
      { output: { id: 'b', re: [6], ty: ['Integer'], to: 'c' } },
    );
  });

  it('takes the call form with a trailing block, the ellipsis after it', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { op: 'watchBlock.', from: 'c' } },
      { input: { id: 'a', op: 'last', from: 'c' } },
      { output: { id: 'a', re: [-1], ty: ['Integer'], to: 'c' } },
      { input: { op: [[6], 'setC.'], ty: [['Integer']], from: 'c' } },
      { input: { id: 'b', op: 'last', from: 'c' } },
      { output: { id: 'b', re: [6], ty: ['Integer'], to: 'c' } },
    );
  });

  it('to an own cell: the handler runs once per change', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { op: 'watchOwn.', from: 'c' } },
      { input: { op: [[1], '$set.'], to: ':val', ty: [['Integer']], from: 'c' } },
      { input: { op: [[2], '$set.'], to: ':val', ty: [['Integer']], from: 'c' } },
      { input: { id: 'b', op: 'firsts', from: 'c' } },
      { output: { id: 'b', re: [2], ty: ['Integer'], to: 'c' } },
    );
  });
});

describe('sub... — compile errors', () => {
  it('is followed by a space', () => {
    expect(() => compileSource(`
      @last *Integer = -1
      @val *Integer = 0
      @watch. = { sub...(@val, (v) -> { @last <- v }) }
    `)).toThrow("'sub...' is followed by a space: 'sub... subject, fn', or in parens 'sub(subject, fn)...'");
  });

  it('takes no parens around what it subscribes to and its function', () => {
    expect(() => compileSource(`
      @last *Integer = -1
      @val *Integer = 0
      @watch. = { sub... (@val, (v) -> { @last <- v }) }
    `)).toThrow("'sub...' takes no parens around what it subscribes to and its function: write 'sub(subject, fn)...'");
  });
});
