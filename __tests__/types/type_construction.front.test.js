import { extract } from '../../index.js';

// Parser support for `term Name(fields)` declarations. A positional field is
// a bare type, keyed by its index among the positional fields; a named field
// is `name: Type` (notes/positional-type-fields-2026-11-26.md).

describe('type declaration — parser', () => {
  it('parses term Point(Integer, Integer)', () => {
    const { ast } = extract('term Point(Integer, Integer)\n');
    expect(ast.types).toEqual([
      {
        type: 'TypeDecl',
        name: 'Point',
        fields: [
          { type: 'TypeField', name: '0', paramTypeEnc: 'Integer' },
          { type: 'TypeField', name: '1', paramTypeEnc: 'Integer' },
        ],
      },
    ]);
    expect(ast.actors).toEqual([]);
  });

  it('takes whitespace between the name and its fields', () => {
    const { ast } = extract('term Point (Integer, Integer)\n');
    expect(ast.types[0].fields.map(f => f.paramTypeEnc)).toEqual(['Integer', 'Integer']);
  });

  it('parses multiple type declarations in one file', () => {
    const { ast } = extract(`
      term Point(Integer, Integer)
      term Pair(Integer, Integer)
    `);
    expect(ast.types.map(t => t.name)).toEqual(['Point', 'Pair']);
  });

  it('coexists with an actor body in the same file', () => {
    const { ast } = extract(`
      term Point(Integer, Integer)

      @ping = () -> ok: 1
    `);
    expect(ast.types).toHaveLength(1);
    expect(ast.types[0].name).toBe('Point');
    expect(ast.actors).toHaveLength(1);
    expect(ast.actors[0].functions.some(f => f.name === '@ping')).toBe(true);
  });

  it('captures each field\'s key and declared type, positional fields first', () => {
    const { ast } = extract('term Mixed(Integer, Text, ok: Boolean)\n');
    const [decl] = ast.types;
    expect(decl.fields).toEqual([
      { type: 'TypeField', name: '0', paramTypeEnc: 'Integer' },
      { type: 'TypeField', name: '1', paramTypeEnc: 'Text' },
      { type: 'TypeField', name: 'ok', paramTypeEnc: 'Boolean', named: true },
    ]);
  });

  it('a positional field after a named one is a parse error', () => {
    expect(() => extract('term Mixed(ok: Boolean, Integer)\n'))
      .toThrow('A positional field follows a named one: positional fields come first (line 1)');
  });

  it('a positional field without a default after one with a default is an error', () => {
    expect(() => extract('term T(Boolean = false, Integer)\n'))
      .toThrow("'term T': a positional field without a default follows one with a default");
  });

  it('a field name without its colon is a parse error', () => {
    expect(() => extract('term Point(x Integer)\n@go = () -> 1\n')).toThrow();
  });

  it('lineal: the fields start on the line below the name', () => {
    expect(extract('term Point\n  Integer\n  y: Integer\n\n@go = () -> 1\n').ast.types[0].fields.map(f => f.name)).toEqual(['0', 'y']);
    expect(() => extract('term Point  Integer\n  Integer\n\n@go = () -> 1\n'))
      .toThrow("'term Point': its fields go on the lines below it, or in parens: 'term Point(…)' (line 1)");
  });
});

// Slice 3: a call whose callee identifier matches a declared type rewrites
// to a TypeConstruction node carrying the type tag and its positional args.
// Validation enforces arg count vs the type's declared field count.

describe('type construction — Name(args)', () => {
  it('rewrites Point(1, 2) into a TypeConstruction node', () => {
    const { ast } = extract(`
      term Point(Integer, Integer)

      @use_point = {
        p = Point(3, 4)
        return result: 1
      }
    `);
    const fn = ast.actors[0].functions.find(f => f.name === '@use_point');
    const assign = fn.body.find(s => s.type === 'Assign' && s.name === 'p');
    expect(assign.value.type).toBe('TypeConstruction');
    expect(assign.value.typeName).toBe('Point');
    expect(assign.value.args).toHaveLength(2);
    expect(assign.value.args[0].type).toBe('IntLiteral');
    expect(assign.value.args[1].type).toBe('IntLiteral');
  });

  it('does not rewrite a call to an undeclared name', () => {
    const { ast } = extract(`
      term Point(Integer, Integer)

      @go = {
        p = Other(3, 4)
        return result: 1
      }
    `);
    const fn = ast.actors[0].functions.find(f => f.name === '@go');
    const assign = fn.body.find(s => s.type === 'Assign' && s.name === 'p');
    expect(assign.value.type).toBe('FunctionCallExpr');
  });
});
