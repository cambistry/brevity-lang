import { extract } from '../../index.js';

describe('use("…") — the manifest', () => {
  it('svc = use("./svc") has one entry, for its source', () => {
    expect(extract(`
      @go = {
        svc = use("./svc")
        return 1
      }
      @get = () -> 1
    `).ast.dependencies.map(d => d.path)).toEqual(['./svc']);
  });

  it('svc = use("./svc") as { n () -> (Integer) } has one entry, for its source', () => {
    expect(extract(`
      @go = {
        svc = use("./svc") as { n () -> (Integer) }
        return 1
      }
      @get = () -> 1
    `).ast.dependencies.map(d => d.path)).toEqual(['./svc']);
  });

  it(':div = use("HTML") has one entry, for its source', () => {
    expect(extract(`
      @go = {
        :div = use("HTML")
        return 1
      }
      @get = () -> 1
    `).ast.dependencies.map(d => d.path)).toEqual(['HTML']);
  });

  it(':div, :span, p: para = use("HTML") has one entry, for its source', () => {
    expect(extract(`
      @go = {
        :div, :span, p: para = use("HTML")
        return 1
      }
      @get = () -> 1
    `).ast.dependencies.map(d => d.path)).toEqual(['HTML']);
  });

  it('n Integer = use("./svc").n() has one entry, for its source', () => {
    expect(extract(`
      @go = {
        n Integer = use("./svc").n()
        return 1
      }
      @get = () -> 1
    `).ast.dependencies.map(d => d.path)).toEqual(['./svc']);
  });

  it('at the file\'s level, too', () => {
    expect(extract(`
      svc = use("./svc")
      @get = () -> 1
    `).ast.dependencies.map(d => d.path)).toEqual(['./svc']);
  });

  it('an entry is hidden: it binds no name of its own', () => {
    expect(extract(`
      @a = () -> use("./svc")
      @get = () -> 1
    `).ast.dependencies).toEqual([{ type: 'Dependency', name: '__use_svc', interface: null, constructorParams: null, path: './svc', hidden: true }]);
  });

  it('`as` on the expression claims the entry\'s shape', () => {
    expect(extract(`
      @a = {
        s = use("./svc") as { n () -> (Integer) }
        return 1
      }
      @get = () -> 1
    `).ast.dependencies).toEqual([
      { type: 'Dependency', name: '__use_svc', interface: '{\n  n () -> (Integer)\n}', constructorParams: null, path: './svc', hidden: true, interfaceDoc: expect.any(Object) },
    ]);
  });

  it('two `use("HTML")` are one entry', () => {
    expect(extract(`
      @a = () -> use("HTML")
      @b = () -> use("HTML")
      @get = () -> 1
    `).ast.dependencies).toEqual([{ type: 'Dependency', name: '__use_HTML', interface: null, constructorParams: null, path: 'HTML', hidden: true }]);
  });

  it('with a `use` statement for the same source, before or after, one entry: the statement\'s', () => {
    expect(extract(`
      use HTML
      @a = () -> use("HTML")
      @get = () -> 1
    `).ast.dependencies.map(d => d.name)).toEqual(['HTML']);
    expect(extract(`
      @a = () -> use("HTML")
      use HTML
      @get = () -> 1
    `).ast.dependencies.map(d => d.name)).toEqual(['HTML']);
  });
});

describe('use("…") — the claimed interface', () => {
  it('claimed twice, differently, is an error', () => {
    expect(() => extract(`
      use Svc = "./svc" as { n () -> (Integer) }
      @a = {
        s = use("./svc") as { m () -> (Integer) }
        return 1
      }
    `)).toThrow(`'use("./svc")' claims a shape its source already has — claim it once, on one 'use'`);
  });
});

describe('use("…") — errors', () => {
  it.each([
    ['a bare name', '@a = () -> use(HTML)', `a 'use' source in an expression is a string: 'use("HTML")'`],
    ['a `::` path', '@a = () -> use(HTML::div)', `'use(HTML::div)' reaches a member: write ':div = use("HTML")'`],
    ['a member reach on the result', '@a = () -> use("HTML")::div', `'use("HTML")::div' isn't supported: write ':div = use("HTML")'`],
    ['interpolation', 'x = 1\n@a = () -> use("/svc/#{x}")', `A 'use' source is static: it takes no interpolation`],
    ['no argument', '@a = () -> use()', `'use(…)' takes one source, a string: 'use("HTML")'`],
    ['more than one', '@a = () -> use("a", "b")', `'use(…)' takes one source, a string: 'use("HTML")'`],
    ['no parens, in value position', '@a = {\n  x = use "./svc"\n  return x\n}', `'use' in an expression takes its source in parens: write 'use("./svc")'`],
  ])('%s', (_, src, message) => {
    expect(() => extract(src)).toThrow(message);
  });
});
