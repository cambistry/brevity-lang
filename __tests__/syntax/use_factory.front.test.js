import { extract } from '../../index.js';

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
      ( k Integer ) -> *{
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
      ( "./svc": Svc, k Integer ) -> *{
        @get = () -> k
      }
    `))
      .toThrow(`A '*' file header is a factory's params and takes no DI ('"./svc"') — declare DI with 'use' in the constructor body`);
  });
});
