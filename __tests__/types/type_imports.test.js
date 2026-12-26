import { extract, compile } from '../../index.js';

// Import binding for types. Reuses the destructure grammar —
// `use :Point = "./geometry"` and `use Point: P = "./geometry"` — and routes via
// the source service's `__typeDecls`.
// Aliases are source-local; the wire tag stays canonical.

const remoteIface = extract(`
  term Point(Integer, Integer)
  term Pair(Integer, Integer)
  @get_origin = () -> coords: Point(0, 0)
`).interface.service;

describe('type imports — destructured type binding', () => {
  it('imports a type via :sigil destructure and constructs locally', () => {
    const { ast } = extract(`
      use :Point = "./geometry"
      @origin = () -> p: Point(0, 0)
    `);
    expect(() => compile(ast, { remotes: [{ path: './geometry', service: remoteIface }] })).not.toThrow();
    expect(ast.importedTypes?.Point).toMatchObject({ remote: 'Point', sourceAlias: './geometry' });
  });

  it('aliased import: P(0, 0) becomes a TypeConstruction with canonical name Point', () => {
    const { ast } = extract(`
      use Point: P = "./geometry"
      @origin = () -> p: P(0, 0)
    `);
    compile(ast, { remotes: [{ path: './geometry', service: remoteIface }] });
    expect(ast.importedTypes?.P?.remote).toBe('Point');
    const fn = ast.actors[0].functions.find(f => f.name === '@origin');
    const reply = fn.body.find(s => s.type === 'Reply');
    expect(reply.fields[0].value).toMatchObject({ type: 'TypeConstruction', typeName: 'Point' });
  });

  it('multiple imports in one destructure list bind together', () => {
    const { ast } = extract(`
      use :Point, :Pair = "./geometry"
      @make = () -> p: Point(0, 0)
      @make2 = () -> q: Pair(1, 2)
    `);
    compile(ast, { remotes: [{ path: './geometry', service: remoteIface }] });
    expect(Object.keys(ast.importedTypes).sort()).toEqual(['Pair', 'Point']);
  });

});

describe('type imports — cross-module type refs (Service::Name)', () => {
  it('accepts Geom::Point in a field annotation when Geom exports Point', () => {
    const { ast } = extract(`
      use Geom = "./geometry"
      term User(Geom::Point)
    `);
    expect(() => compile(ast, { remotes: [{ path: './geometry', service: remoteIface }] })).not.toThrow();
  });

  it('cross-module ref in a parameter annotation is validated', () => {
    const { ast } = extract(`
      use Geom = "./geometry"
      @go = (p: Geom::Point) -> ok: 1
    `);
    expect(() => compile(ast, { remotes: [{ path: './geometry', service: remoteIface }] })).not.toThrow();
  });
});

describe('type imports — wire registry includes imported types', () => {
  it('emits canonical (remote) name even when imported under an alias', () => {
    const { ast } = extract(`
      use Point: P = "./geometry"
      @origin = () -> p: P(0, 0)
    `);
    const code = compile(ast, { remotes: [{ path: './geometry', service: remoteIface }] });
    expect(code).toMatch(/_bv_types\s*=\s*\{[^}]*"\.\/geometry:Point":\s*\{\s*key:\s*"\.\/geometry:Point",\s*fields:\s*\["0",\s*"1"\]/);
  });
});
