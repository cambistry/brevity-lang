import { createActor, expectActorBehavior } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// Capture → Hydrate round-trip
// ═══════════════════════════════════════════════════════════════════════════════

// One source for every describe: each reads back only its own cells.
const source = `
    count *Integer = 0
    label *Text = ""
    score *Integer = 0
    active *Boolean = false
    transform *Function = (x Integer) ->  x as Integer

    @inc! = { count <- count + 1; return :count }

    @setLabel! = (
      val: Text
    ) -->
      label <- val
      return :val
    end @setLabel!

    @setScore! = (
      val: Integer
    ) -->
      score <- val
      active <- true
      return :val
    end @setScore!

    @useDouble. = () -->
      transform <- (x Integer) ->  x * 2 as Integer
    end @useDouble

    @apply = (
      n: Integer
    ) -->
      result Integer = transform(n)
      return :result
    end @apply
`;

describe('capture/hydrate round-trip — integer counter', () => {
  it('hydrated actor has captured state', async () => {
    const original = await createActor(source);
    await original.sendAsync({ id: '1', op: 'inc!', from: 'c' });
    await original.sendAsync({ id: '2', op: 'inc!', from: 'c' });
    await original.sendAsync({ id: '3', op: 'inc!', from: 'c' });
    await original.sendAsync({ id: '4', cam: 'capture', from: 'p' });
    const snapshot = original.posts.find(o => o.id === '4').re[0];
    const restored = await createActor(source);
    await restored.sendAsync({ id: '1', cam: [snapshot, 'hydrate'], from: 'p' });
    await expectActorBehavior(restored,
      { input: { id: '2', test: { get: '~count' }, from: 't' } },
      { output: { id: '2', 'ty': ['Integer'], re: [3], to: 't' } },
    );
  });

  it('hydrated actor continues from captured state', async () => {
    const original = await createActor(source);
    await original.sendAsync({ id: '1', op: 'inc!', from: 'c' });
    await original.sendAsync({ id: '2', op: 'inc!', from: 'c' });
    await original.sendAsync({ id: '3', op: 'inc!', from: 'c' });
    await original.sendAsync({ id: '4', cam: 'capture', from: 'p' });
    const snapshot = original.posts.find(o => o.id === '4').re[0];
    const restored = await createActor(source);
    await restored.sendAsync({ id: '1', cam: [snapshot, 'hydrate'], from: 'p' });
    await restored.sendAsync({ id: '2', op: 'inc!', from: 'c' });
    await expectActorBehavior(restored,
      { input: { id: '3', test: { get: '~count' }, from: 't' } },
      { output: { id: '3', 'ty': ['Integer'], re: [4], to: 't' } },
    );
  });
});

describe('capture/hydrate round-trip — multiple types', () => {
  let restored;

  beforeAll(async () => {
    const original = await createActor(source);
    await original.sendAsync({ id: '1', op: [[{ val: 'player1' }], 'setLabel!'], 'ty': [[{ val: 'Text' }]], from: 'c' });
    await original.sendAsync({ id: '2', op: [[{ val: 42 }], 'setScore!'], 'ty': [[{ val: 'Integer' }]], from: 'c' });
    await original.sendAsync({ id: '3', cam: 'capture', from: 'p' });
    const snapshot = original.posts.find(o => o.id === '3').re[0];

    restored = await createActor(source);
    await restored.sendAsync({ id: '1', cam: [snapshot, 'hydrate'], from: 'p' });
  });

  it('all types survive the round-trip', async () => {
    await expectActorBehavior(restored,
      { input: { id: '2', test: { get: '~label' }, from: 't' } },
      { output: { id: '2', 'ty': ['Text'], re: ['player1'], to: 't' } },
      { input: { id: '3', test: { get: '~score' }, from: 't' } },
      { output: { id: '3', 'ty': ['Integer'], re: [42], to: 't' } },
      { input: { id: '4', test: { get: '~active' }, from: 't' } },
      { output: { id: '4', 'ty': ['Boolean'], re: [true], to: 't' } },
    );
  });
});

describe('capture/hydrate round-trip — clone divergence', () => {
  let cloneA, cloneB;

  beforeAll(async () => {
    const original = await createActor(source);
    await original.sendAsync({ id: '1', op: 'inc!', from: 'c' });
    await original.sendAsync({ id: '2', op: 'inc!', from: 'c' });
    await original.sendAsync({ id: '3', op: 'inc!', from: 'c' });
    await original.sendAsync({ id: '4', cam: 'capture', from: 'p' });
    const snapshot = original.posts.find(o => o.id === '4').re[0];

    // Clone A: inc twice
    cloneA = await createActor(source);
    await cloneA.sendAsync({ id: '1', cam: [snapshot, 'hydrate'], from: 'p' });
    await cloneA.sendAsync({ id: '2', op: 'inc!', from: 'c' });
    await cloneA.sendAsync({ id: '3', op: 'inc!', from: 'c' });

    // Clone B: no inc
    cloneB = await createActor(source);
    await cloneB.sendAsync({ id: '1', cam: [snapshot, 'hydrate'], from: 'p' });
  });

  it('clone A diverges from snapshot', async () => {
    await expectActorBehavior(cloneA,
      { input: { id: '4', test: { get: '~count' }, from: 't' } },
      { output: { id: '4', 'ty': ['Integer'], re: [5], to: 't' } },
    );
  });

  it('clone B stays at snapshot', async () => {
    await expectActorBehavior(cloneB,
      { input: { id: '2', test: { get: '~count' }, from: 't' } },
      { output: { id: '2', 'ty': ['Integer'], re: [3], to: 't' } },
    );
  });
});

describe('capture/hydrate round-trip — function reference', () => {
  let restored;

  beforeAll(async () => {
    const original = await createActor(source);
    await original.sendAsync({ id: '1', op: 'useDouble.', from: 'c' });
    await original.sendAsync({ id: '2', op: [[{ n: 7 }], 'apply'], 'ty': [[{ n: 'Integer' }]], from: 'c' });
    // Verify double is active (useDouble is silent, no output)
    expect(original.posts.find(o => o.id === '2')).toEqual(expect.objectContaining({ re: [{ result: 14 }] }));

    await original.sendAsync({ id: '3', cam: 'capture', from: 'p' });
    const snapshot = original.posts.find(o => o.id === '3').re[0];

    restored = await createActor(source);
    await restored.sendAsync({ id: '1', cam: [snapshot, 'hydrate'], from: 'p' });
  });

  it('hydrated actor uses the captured behavior', async () => {
    await expectActorBehavior(restored,
      { input: { id: '2', op: [[{ n: 3 }], 'apply'], 'ty': [[{ n: 'Integer' }]], from: 'c' } },
      { output: expect.objectContaining({ re: [{ result: 6 }] }) },
    );
  });
});
