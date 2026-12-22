import { extract } from '../../index.js';

// A file's types are its service document's `types`, each an entry list: positional
// fields as items, named ones in an object after them
// (notes/plover-type-encoding-2026-11-21.md, notes/positional-type-fields-2026-11-26.md).
// Named fields' names are part of the contract.

describe('type interface — the document\'s types', () => {
  it('positional fields', () => {
    const { interface: iface } = extract(`
      term Point(Integer, Integer)
    `);
    expect(iface.service.types).toEqual({ ':Point': ['Integer', 'Integer'] });
  });

  it('a field with a default is optional', () => {
    const { interface: iface } = extract(`
      term Prefs(Text = "plain", size: Integer = 12)
    `);
    expect(iface.service.types).toEqual({ ':Prefs': [['%opt', 'Text'], { size: ['%opt', 'Integer'] }] });
  });

  it('a nullable field is optional, its default null', () => {
    const { interface: iface } = extract(`
      term Game(Boolean?, turn: Integer?, players: List[Text]?)
    `);
    expect(iface.service.types).toEqual({
      ':Game': [['%opt', ['%or', 'Boolean', null]], { turn: ['%opt', ['%or', 'Integer', null]], players: ['%opt', ['%or', ['%t', 'List', ['Text']], null]] }],
    });
  });

  it('named fields', () => {
    const { interface: iface } = extract(`
      term Rank(Integer, kind: Text)
    `);
    expect(iface.service.types).toEqual({ ':Rank': ['Integer', { kind: 'Text' }] });
  });

  it('a type reached through another actor', () => {
    const { interface: iface } = extract(`
      term User(Geom::Profile)
    `);
    expect(iface.service.types).toEqual({ ':User': ['Geom:Profile'] });
  });

  it('a type with no fields', () => {
    const { interface: iface } = extract(`
      term Empty()
    `);
    expect(iface.service.types).toEqual({ ':Empty': [] });
  });

  it('multiple type declarations all appear in interface', () => {
    const { interface: iface } = extract(`
      term Point(Integer, Integer)
      term Pair(Integer, Integer)
    `);
    expect(iface.service.types).toEqual({
      ':Point': ['Integer', 'Integer'],
      ':Pair': ['Integer', 'Integer'],
    });
  });

  it('a node has its ops, then its types', () => {
    const { interface: iface } = extract(`
      term Point(Integer, Integer)
      @get = () -> coords: 1
    `);
    expect(iface.service).toEqual({
      public: { get: [{ re: [{ coords: 'Integer' }], writes: false }] },
      types: { ':Point': ['Integer', 'Integer'] },
    });
  });
});
