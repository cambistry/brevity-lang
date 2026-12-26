import { extract } from '../../index.js';

describe('use in inner scopes — the manifest', () => {
  it('a `use` in a branch that never runs is still an entry', () => {
    expect(extract(`
      @a = (c Boolean) -> {
        if false {
          use Never = "./never"
        }
        return 1
      }
    `).ast.dependencies.map(d => d.path)).toEqual(['./never']);
  });

  it('the same source at top level and inside is one entry', () => {
    const src = `
      use Shared = "./shared" as { n () -> (Integer) }
      @a = {
        use S2 = "./shared"
        x Integer = S2.n()
        return x
      }
    `;
    expect(extract(src).ast.dependencies.map(d => [d.name, d.path])).toEqual([['Shared', './shared']]);
  });

  it('an inner typed value shares the top-level entry for its key', () => {
    const src = `
      use limit Integer = limit
      @a = {
        use n Integer = limit
        return n + 1
      }
    `;
    expect(extract(src).ast.dependencies).toEqual([expect.objectContaining({ type: 'FileParam', name: 'limit', paramTypeEnc: 'Integer' })]);
  });

  it('an inner typed value of a different type is an error', () => {
    expect(() => extract(`
      use limit Integer = limit
      @a = {
        use n Text = limit
        return n
      }
    `))
      .toThrow("'use n Text = limit': 'limit' is a value of type 'Integer' elsewhere in this file — one value has one type");
  });
});
