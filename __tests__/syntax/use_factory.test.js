import { createActor, expectActorBehavior } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// `use` in a `*` factory file
//
// A factory file (`*( params ) -->`, `*{ … }`, `( params ) -> *{ … }`) may
// declare `use` in its constructor body, as a singleton does: hoisted into the
// file's manifest, one entry per binding, granted at load. Each instance is its
// own actor, so a call its code makes goes out from that instance (the host
// stamps `fr` on the way out, as for any actor it holds).
// See notes/use-di-2026-11-17.md ("Factory files and the trailing `*` section").
// ═══════════════════════════════════════════════════════════════════════════════

// The lineal header, `*( params ) -->`, with `use` after the handler that calls it; the two-instance
// describe spawns it too.
const lineal = `
  *(
    k Integer
  ) -->
  @get = {
    x Integer = Svc.n()
    return x + k
  }
  use Svc = "./svc" as { n () -> (Integer) }
`;

// `( params ) -> *{ … }`, with an inner `use` in a second handler's body, of its own path.
const paramsBlock = `
  ( k Integer ) -> *{
    use Svc = "./svc" as { n () -> (Integer) }
    @get = {
      x Integer = Svc.n()
      return x + k
    }
    @inner = {
      use Inner = "./inner" as { n () -> (Integer) }
      x Integer = Inner.n()
      return x + k
    }
  }
`;

describe('use in a factory file — instances call the dependency', () => {
  it('the lineal `*` header, with `use` after the handler that calls it', async () => {
    const actor = await createActor(lineal, { constructorArgs: [5] });
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'get', fr: 'c' } },
      { output: { id: '1', op: 'n', to: './svc', fr: ':get' } },
      { input: { id: '1', re: 2, ty: 'Integer', fr: './svc' } },
      { output: { id: '1', re: 7, ty: 'Integer', to: 'c' } },
    );
  });

  it('`*{ … }`', async () => {
    const actor = await createActor(`
      () -> *{
        @get = {
          x Integer = Svc.n()
          return x
        }
        use Svc = "./svc" as { n () -> (Integer) }
      }
    `);
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'get', fr: 'c' } },
      { output: { id: '1', op: 'n', to: './svc', fr: ':get' } },
      { input: { id: '1', re: 3, ty: 'Integer', fr: './svc' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
    );
  });

  it('`( params ) -> *{ … }`', async () => {
    const actor = await createActor(paramsBlock, { constructorArgs: [10] });
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'get', fr: 'c' } },
      { output: { id: '1', op: 'n', to: './svc', fr: ':get' } },
      { input: { id: '1', re: 1, ty: 'Integer', fr: './svc' } },
      { output: { id: '1', re: 11, ty: 'Integer', to: 'c' } },
    );
  });

  it('an inner `use`, in a handler body', async () => {
    const actor = await createActor(paramsBlock, { constructorArgs: [4] });
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'inner', fr: 'c' } },
      { output: { id: '1', op: 'n', to: './inner', fr: ':inner' } },
      { input: { id: '1', re: 4, ty: 'Integer', fr: './inner' } },
      { output: { id: '1', re: 8, ty: 'Integer', to: 'c' } },
    );
  });
});

describe('use in a factory file — two instances', () => {
  it('each instance calls the dependency itself, and gets its own reply', async () => {
    const one = await createActor(lineal, { constructorArgs: [1] });
    const two = await createActor(lineal, { constructorArgs: [2] });
    await expectActorBehavior(one, { input: { id: '1', op: 'get', fr: 'c' } }, { output: { id: '1', op: 'n', to: './svc', fr: ':get' } });
    await expectActorBehavior(two, { input: { id: '1', op: 'get', fr: 'c' } }, { output: { id: '1', op: 'n', to: './svc', fr: ':get' } });
    await expectActorBehavior(two,
      { input: { id: '1', re: 20, ty: 'Integer', fr: './svc' } },
      { output: { id: '1', re: 22, ty: 'Integer', to: 'c' } },
    );
    await expectActorBehavior(one,
      { input: { id: '1', re: 10, ty: 'Integer', fr: './svc' } },
      { output: { id: '1', re: 11, ty: 'Integer', to: 'c' } },
    );
  });
});

