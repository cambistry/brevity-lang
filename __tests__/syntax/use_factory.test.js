import { createActor, expectActorBehavior } from '../helpers.js';
import { extract } from '../../index.js';

// ═══════════════════════════════════════════════════════════════════════════════
// `use` in a `*` factory file
//
// A factory file (the lineal `*` header, `*{ … }`, `*( params ) { … }`) may
// declare `use` in its constructor body, as a singleton does: hoisted into the
// file's manifest, one entry per binding, granted at load. Each instance is its
// own actor, so a call its code makes goes out from that instance (the host
// stamps `from` on the way out, as for any actor it holds).
// See notes/use-di-2026-11-17.md ("Factory files and the trailing `*` section").
// ═══════════════════════════════════════════════════════════════════════════════


// The lineal `*` header, with `use` after the handler that calls it; the two-instance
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

// `*( params ) { … }`, with an inner `use` in a second handler's body, of its own path.
const paramsBlock = `
  *( k Integer ) -> {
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
      { input: { id: '1', op: 'get', from: 'c' } },
      { output: { id: '1', op: 'n', to: './svc', from: ':get' } },
      { input: { id: '1', re: [2], ty: ['Integer'], from: './svc' } },
      { output: { id: '1', re: [7], ty: ['Integer'], to: 'c' } },
    );
  });

  it('`*{ … }`', async () => {
    const actor = await createActor(`
      *{
        @get = {
          x Integer = Svc.n()
          return x
        }
        use Svc = "./svc" as { n () -> (Integer) }
      }
    `);
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'get', from: 'c' } },
      { output: { id: '1', op: 'n', to: './svc', from: ':get' } },
      { input: { id: '1', re: [3], ty: ['Integer'], from: './svc' } },
      { output: { id: '1', re: [3], ty: ['Integer'], to: 'c' } },
    );
  });

  it('`*( params ) -> { … }`', async () => {
    const actor = await createActor(paramsBlock, { constructorArgs: [10] });
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'get', from: 'c' } },
      { output: { id: '1', op: 'n', to: './svc', from: ':get' } },
      { input: { id: '1', re: [1], ty: ['Integer'], from: './svc' } },
      { output: { id: '1', re: [11], ty: ['Integer'], to: 'c' } },
    );
  });

  it('an inner `use`, in a handler body', async () => {
    const actor = await createActor(paramsBlock, { constructorArgs: [4] });
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'inner', from: 'c' } },
      { output: { id: '1', op: 'n', to: './inner', from: ':inner' } },
      { input: { id: '1', re: [4], ty: ['Integer'], from: './inner' } },
      { output: { id: '1', re: [8], ty: ['Integer'], to: 'c' } },
    );
  });
});

describe('use in a factory file — two instances', () => {
  it('each instance calls the dependency itself, and gets its own reply', async () => {
    const one = await createActor(lineal, { constructorArgs: [1] });
    const two = await createActor(lineal, { constructorArgs: [2] });
    await expectActorBehavior(one, { input: { id: '1', op: 'get', from: 'c' } }, { output: { id: '1', op: 'n', to: './svc', from: ':get' } });
    await expectActorBehavior(two, { input: { id: '1', op: 'get', from: 'c' } }, { output: { id: '1', op: 'n', to: './svc', from: ':get' } });
    await expectActorBehavior(two,
      { input: { id: '1', re: [20], ty: ['Integer'], from: './svc' } },
      { output: { id: '1', re: [22], ty: ['Integer'], to: 'c' } },
    );
    await expectActorBehavior(one,
      { input: { id: '1', re: [10], ty: ['Integer'], from: './svc' } },
      { output: { id: '1', re: [11], ty: ['Integer'], to: 'c' } },
    );
  });
});

describe('use in a factory file — the manifest', () => {
  it('its entries join the params', () => {
    expect(extract(`
      *(
        k Integer
      ) -->
      use Svc = "./svc" as { n () -> (Integer) }
      @get = () -> k
    `).ast.dependencies).toEqual([
      expect.objectContaining({ type: 'FileParam', name: 'k' }),
      expect.objectContaining({ type: 'Dependency', name: 'Svc', path: './svc' }),
    ]);
  });

  it('the same entry twice is one', () => {
    const src = `
      *( k Integer ) -> {
        use Svc = "./svc" as { n () -> (Integer) }
        use Svc = "./svc" as { n () -> (Integer) }
        @get = () -> k
      }
    `;
    expect(extract(src).ast.dependencies.filter(d => d.type === 'Dependency')).toHaveLength(1);
  });

  it('an inner `use` of a top-level source shares its entry', () => {
    const src = `
      *(
        k Integer
      ) -->
      use Svc = "./svc" as { n () -> (Integer) }
      @get = {
        use S = "./svc"
        x Integer = S.n()
        return x
      }
    `;
    expect(extract(src).ast.dependencies.filter(d => d.type === 'Dependency').map(d => [d.name, d.path])).toEqual([['Svc', './svc']]);
  });

  it('a dependency entry in the factory\'s params is an error that points to `use`', () => {
    expect(() => extract(`
      *(
        k Integer
        "./svc": Svc
      ) -->
      @get = () -> k
    `))
      .toThrow(`A '*' file header is a factory's params and takes no DI ('"./svc"') — declare DI with 'use' in the constructor body`);
    expect(() => extract(`
      *( "./svc": Svc, k Integer ) -> {
        @get = () -> k
      }
    `))
      .toThrow(`A '*' file header is a factory's params and takes no DI ('"./svc"') — declare DI with 'use' in the constructor body`);
  });
});
