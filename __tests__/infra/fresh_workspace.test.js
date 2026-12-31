import { freshRunner, expectActorBehavior } from '../helpers.js';

// A new worker's first build runs the code it's given. A rust workspace starts as a clone of the
// first worker's (src/codegen/rust/index.js), its cargo state that one's: the clone's own source
// is what cargo builds, and the binary cached is the new code's, its mark checked
// (__tests__/rust-cache.js). The reply is this run's own number, so the code is new each run,
// built, never found in the cache.
const n = Math.floor(Math.random() * 1e9);
const runner = await freshRunner();
afterAll(() => runner.discard());

describe("a new worker's first build", () => {
  it('runs its own code', async () => {
    const actor = await runner.createActor(`@one = { return ${n} }`);
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'one', fr: 'c' } },
      { output: { id: '1', re: n, ty: 'Integer', to: 'c' } },
    );
  });
});
