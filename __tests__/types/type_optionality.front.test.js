import { extract } from '../../index.js';

// A field or param may be omitted when it has a default, and only then
// (notes/optional-params-2026-12-04.md). A type field's default is a literal of its
// type; a nullable one defaults to null unwritten. An omitted field takes its default
// where the value is built and where it is decoded, so a value is whole. Types show the
// optional fields and params bracketed: `(Text, [Text], x: Integer, [y: Boolean])`.

describe('type defaults — declarations', () => {
  it('a field with a default, and a nullable one, is optional', () => {
    const { ast } = extract(`
      term Game(
        Boolean = false,
        turn: Integer?,
        name: Text
      )
    `);
    expect(ast.types[0].fields.map(f => !!f.optional)).toEqual([true, true, false]);
  });
});

describe('types show their optional fields bracketed', () => {
  it('a function type in source takes its optional inputs bracketed', () => {
    const { interface: iface } = extract(`
      term Btn(on: (Integer, [Text], k: Integer, [j: Boolean]) -> ())
    `);
    expect(iface.service.types[':Btn']).toEqual({ on: ['=f', { args: ['=', 'Integer', ['=opt', 'Text'], { k: 'Integer', j: ['=opt', 'Boolean'] }], re: [], writes: false }] });
  });

  it('in the one shape: required, [optional] positional, then required, [optional] named', () => {
    expect(() => extract(`
      term Btn(on: ([Text], Integer) -> ())
    `)).toThrow("A function type's inputs go required positional, [optional positional], required named, [optional named]");
  });

  it('a group holds positional inputs or named ones', () => {
    expect(() => extract(`
      term Btn(on: ([Text, k: Integer]) -> ())
    `)).toThrow('An optional group holds positional inputs or named ones, not both');
  });
});

describe('type defaults — a named field typed by its default', () => {
  it('takes its default\'s type', () => {
    const { interface: iface } = extract(`
      term Prefs(Text = "plain", size: = 12, bold: = false)
    `);
    expect(iface.service.types).toEqual({ ':Prefs': ['=', ['=opt', 'Text'], { size: ['=opt', 'Integer'], bold: ['=opt', 'Boolean'] }] });
  });

  it('a null default gives no type', () => {
    expect(() => extract(`
      term Prefs(size: = null)
    `)).toThrow("Field 'size': a default of null gives no type — write 'size: Type = null' (line 2)");
  });
});
