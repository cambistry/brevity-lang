import { extract } from '../../index.js';
import { compileSource, expectBehavior, createActor, expectActorBehavior } from '../helpers.js';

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

  it('a nullable positional field before a required one is required', () => {
    expect(() => compileSource(`
      term T(Text?, Integer)
      @go = () -> { t = T("a"); return 1 }
    `)).toThrow('expects 2 positional arguments, got 1');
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

// Slice 2: each declared type has a canonical home in its file. Validation
// enforces uppercase naming, no duplicate type names, no duplicate fields.

describe('type declaration — registry validation', () => {
  it('accepts a well-formed declaration alongside an actor', () => {
    expect(() => compileSource(`
      term Point(Integer, Integer)
      @ping = () -> result: 1
    `)).not.toThrow();
  });

  it('accepts a lowercase type name — capitalization is convention', () => {
    expect(() => compileSource('term point(Integer)\n@ping = () -> ok: 1\n')).not.toThrow();
  });

  it('rejects two declarations of the same type name', () => {
    expect(() => compileSource(`
      term Point(Integer, Integer)
      term Point(Integer, Integer)
      @ping = () -> ok: 1
    `)).toThrow(/Duplicate type declaration: 'Point'/);
  });

  it('rejects duplicate field names within a type', () => {
    expect(() => compileSource(`
      term Point(x: Integer, x: Integer)
      @ping = () -> ok: 1
    `)).toThrow(/Duplicate field 'x' in 'Point'/);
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

  it('rejects too few arguments', () => {
    expect(() => compileSource(`
      term Point(Integer, Integer)
      @go = {
        p = Point(1)
        return result: 1
      }
    `)).toThrow(/Type construction 'Point\(\.\.\.\)' expects 2 positional arguments, got 1/);
  });

  it('rejects too many arguments', () => {
    expect(() => compileSource(`
      term Point(Integer, Integer)
      @go = {
        p = Point(1, 2, 3)
        return result: 1
      }
    `)).toThrow(/Type construction 'Point\(\.\.\.\)' expects 2 positional arguments, got 3/);
  });

  // A construction takes its fields' types as a call takes its params'.
  it('rejects a positional arg of another type', () => {
    expect(() => compileSource(`
      term Point(Integer, Integer)
      @go = {
        p = Point(1, "two")
        return result: 1
      }
    `)).toThrow("Type construction 'Point(...)' positional arg 2: 'Text' is not assignable to 'Integer'");
  });

  it('rejects a named arg of another type, a function field included', () => {
    expect(() => compileSource(`
      term Holder(fn: () -> (Integer))
      @go = {
        h = Holder(fn: 3)
        return result: 1
      }
    `)).toThrow("Type construction 'Holder(...)' named arg 'fn': 'Integer' is not assignable to '() -> (Integer)'");
  });

  it('compiles a construction without requiring a type annotation on the local', () => {
    expect(() => compileSource(`
      term Point(Integer, Integer)
      @go = {
        p = Point(1, 2)
        return result: 1
      }
    `)).not.toThrow();
  });

  it('emits a tagged object carrying the field keys', () => {
    const { output } = compileSource(`
      term Point(Integer, y: Integer)
      @go = {
        p = Point(7, y: 8)
        return result: 1
      }
    `);
    expect(output).toMatch(/__type:\s*":Point"/);
    expect(output).toMatch(/"0":\s*7n/);
    expect(output).toMatch(/"y":\s*8n/);
  });
});

// A field given a call takes the call's value, as an operand does: a function of the file's,
// or of a type's namespace, by name or in position.
describe('type construction — a call as a field\'s value', () => {
  const script = `
    term Meta(status: Text | null, created: Text | null)
    term Pair(Text, Integer)
    term Doc(Text) {
      @field = (k Text) -> "#{k}!"
    }
    pick = (k Text) -> k
    num = () -> 3
    @named = {
      m Meta = Meta(status: pick("s"), created: Doc.field("c"))
      return m
    }
    @positional = {
      p Pair = Pair(pick("a"), num())
      return p
    }
  `;

  it('by name', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'named', from: 'c' } },
      { output: { id: '1', re: [[{ status: 's', created: 'c!' }]], ty: [':Meta'], to: 'c' } },
    );
  });

  it('in position', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'positional', from: 'c' } },
      { output: { id: '1', re: [['a', 3]], ty: [':Pair'], to: 'c' } },
    );
  });
});

// `term` declares a value type; `type` is an ordinary name (notes/term-declares-a-value-type-2026-12-08.md).
describe('type is an ordinary name', () => {
  const script = `
    term Item(type: Text, n: Integer)
    @kind = (type Text) -> {
      item Item = Item(type: type, n: 1)
      return item.type
    }
    @local = {
      type = "a"
      return type
    }
    pair = () -> (type: "d", n: 2)
    @named = (type: Text) -> type
    @destructured = {
      :type, :n = pair()
      return type
    }
    @mapped = {
      return List.map(["e"], (type) -> type)
    }
  `;

  it('a field and a param', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['b'], 'kind'], ty: [['Text']], from: 'c' } },
      { output: { id: '1', re: ['b'], ty: ['Text'], to: 'c' } },
    );
  });

  it('a local', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'local', from: 'c' } },
      { output: { id: '1', re: ['a'], ty: ['Text'], to: 'c' } },
    );
  });

  it('a named param', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[{ type: 'f' }], 'named'], ty: [[{ type: 'Text' }]], from: 'c' } },
      { output: { id: '1', re: ['f'], ty: ['Text'], to: 'c' } },
    );
  });

  it("a destructure's name", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'destructured', from: 'c' } },
      { output: { id: '1', re: ['d'], ty: ['Text'], to: 'c' } },
    );
  });

  it("a lambda's param", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'mapped', from: 'c' } },
      { output: { id: '1', re: [['e']], ty: [['%t', 'List', ['Text']]], to: 'c' } },
    );
  });
});

describe('type names a cell', () => {
  const script = `
    type *Text = "c"
    @get = { return type }
    @put! = (t Text) -> { type <- t }
  `;

  it('read, written and read back', async () => {
    const actor = await createActor(script);
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'get', from: 'c' } },
      { output: { id: '1', re: ['c'], ty: ['Text'], to: 'c' } },
      { input: { id: '2', op: [['x'], 'put!'], ty: [['Text']], from: 'c' } },
      { output: { id: '2', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '3', op: 'get', from: 'c' } },
      { output: { id: '3', re: ['x'], ty: ['Text'], to: 'c' } },
    );
  });
});

describe('type declares nothing', () => {
  it("'type T(…)' is an error", () => {
    expect(() => compileSource(`
      type Point(Integer, Integer)
      @go = () -> 1
    `)).toThrow();
  });
});
