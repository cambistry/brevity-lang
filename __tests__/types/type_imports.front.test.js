import { compile } from '../front/helpers.js';
import { extract } from '../../index.js';
import { parseInterface } from '../../src/parser_interface.js';

// Import binding for types. Reuses the destructure grammar —
// `use :Point = "./geometry"` and `use Point: P = "./geometry"` — and routes via
// the source service's `__typeDecls`.
// Aliases are source-local; the wire tag stays canonical.

const remoteIface = extract(`
  term Point(Integer, Integer)
  term Pair(Integer, Integer)
  @get_origin = () -> coords: Point(0, 0)
`).interface.service;

describe('type imports — interface parser captures `term Name(...)`', () => {
  it('parses a single typedecl into __typeDecls', () => {
    const parsed = parseInterface('{ term Point(Integer, Integer) }');
    expect(parsed.__typeDecls).toEqual({
      Point: {
        fields: [
          { type: 'TypeField', name: '0', paramType: 'Integer' },
          { type: 'TypeField', name: '1', paramType: 'Integer' },
        ],
      },
    });
  });

  it('parses optional/named field forms: the optional ones bracketed', () => {
    const parsed = parseInterface(`{
      term Game(
        [Boolean],
        [turn: Integer, players: List[Text]]
      )
    }`);
    expect(parsed.__typeDecls.Game.fields).toEqual([
      { type: 'TypeField', name: '0', paramType: 'Boolean', optional: true },
      { type: 'TypeField', name: 'turn', paramType: 'Integer', optional: true, named: true },
      { type: 'TypeField', name: 'players', paramType: 'List[Text]', optional: true, named: true },
    ]);
  });

  it('parses the empty type', () => {
    const parsed = parseInterface('{ term Empty() }');
    expect(parsed.__typeDecls.Empty).toEqual({ fields: [] });
  });

  it('keeps method entries alongside typedecls', () => {
    const parsed = parseInterface(`{
      term Point(Integer, Integer)
      get_origin () -> (coords: Point)
    }`);
    expect(Object.keys(parsed.__typeDecls)).toEqual(['Point']);
    expect(parsed.get_origin).toBeDefined();
  });
});

describe('type imports — destructured type binding', () => {
  it('rejects local type colliding with destructured type name', () => {
    const { ast } = extract(`
      use :Point = "./geometry"
      term Point(Integer, Integer)
    `);
    expect(() => compile(ast, { remotes: [{ path: './geometry', service: remoteIface }] }))
      .toThrow(/collides with local 'Point'/);
  });

  it('imported type construction validates against remote field count', () => {
    const { ast } = extract(`
      use :Point = "./geometry"
      @bad = () -> p: Point(0)
    `);
    expect(() => compile(ast, { remotes: [{ path: './geometry', service: remoteIface }] }))
      .toThrow(/expects 2 positional arguments, got 1/);
  });

  it('a type the source does not export is a compile error, not an actor construction', () => {
    const { ast } = extract(`
      use :Pont = "./geometry"
      @make = () -> p: Pont(0, 0)
    `);
    expect(() => compile(ast, { remotes: [{ path: './geometry', service: remoteIface }] }))
      .toThrow("'Pont' is not exported by './geometry'");
  });
});

describe('type imports — cross-module type refs (Service::Name)', () => {
  it('rejects Geom::NoSuch when NoSuch is not exported', () => {
    const { ast } = extract(`
      use Geom = "./geometry"
      term User(Geom::NoSuch)
    `);
    expect(() => compile(ast, { remotes: [{ path: './geometry', service: remoteIface }] }))
      .toThrow(/'NoSuch' is not exported by 'Geom'/);
  });

  it('a dependency\'s type named bare is not a type here: it is reached through the dependency', () => {
    const { ast } = extract(`
      use Geom = "./geometry"
      @far = () -> {
        coords: p Point = Geom.get_origin()
        return p
      }
    `);
    expect(() => compile(ast, { remotes: [{ path: './geometry', service: remoteIface }] })).toThrow("'Point' is not a type");
  });

  it('named through the dependency, it is', () => {
    const { ast } = extract(`
      use Geom = "./geometry"
      @far = () -> {
        coords: p Geom::Point = Geom.get_origin()
        return p
      }
    `);
    expect(() => compile(ast, { remotes: [{ path: './geometry', service: remoteIface }] })).not.toThrow();
  });

  it('a document written here names its own types bare inside it', () => {
    const { ast } = extract(`
      use Geom = "./geometry" as {
        term Point(Integer, Integer)
        get_origin () -> (coords: Point)
      }
      @far = () -> {
        coords: p Geom::Point = Geom.get_origin()
        return p
      }
    `);
    expect(() => compile(ast)).not.toThrow();
  });

  it('rejects Alias::Name when Alias is not a declared dependency', () => {
    const { ast } = extract(`
      term User(NoSuch::Point)
    `);
    expect(() => compile(ast)).toThrow(/unknown dependency alias 'NoSuch'/);
  });
});
