import { compileSource, expectBehavior, createActor, expectActorBehavior } from '../helpers.js';

// Parser support for `term Name(fields)` declarations. A positional field is
// a bare type, keyed by its index among the positional fields; a named field
// is `name: Type` (notes/positional-type-fields-2026-11-26.md).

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
});

// Slice 3: a call whose callee identifier matches a declared type rewrites
// to a TypeConstruction node carrying the type tag and its positional args.
// Validation enforces arg count vs the type's declared field count.

describe('type construction — Name(args)', () => {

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
      { input: { id: '1', op: 'named', fr: 'c' } },
      { output: { id: '1', re: { status: 's', created: 'c!' }, ty: ':Meta', to: 'c' } },
    );
  });

  it('in position', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'positional', fr: 'c' } },
      { output: { id: '1', re: ['a', 3], ty: ':Pair', to: 'c' } },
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
      { input: { id: '1', op: { kind: 'b' }, ty: 'Text', fr: 'c' } },
      { output: { id: '1', re: 'b', ty: 'Text', to: 'c' } },
    );
  });

  it('a local', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'local', fr: 'c' } },
      { output: { id: '1', re: 'a', ty: 'Text', to: 'c' } },
    );
  });

  it('a named param', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { named: { type: 'f' } }, ty: { type: 'Text' }, fr: 'c' } },
      { output: { id: '1', re: 'f', ty: 'Text', to: 'c' } },
    );
  });

  it("a destructure's name", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'destructured', fr: 'c' } },
      { output: { id: '1', re: 'd', ty: 'Text', to: 'c' } },
    );
  });

  it("a lambda's param", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'mapped', fr: 'c' } },
      { output: { id: '1', re: 'e', ty: ['%t', 'List', 'Text'], to: 'c' } },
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
      { input: { id: '1', op: 'get', fr: 'c' } },
      { output: { id: '1', re: 'c', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: { 'put!': 'x' }, ty: 'Text', fr: 'c' } },
      { output: { id: '2', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '3', op: 'get', fr: 'c' } },
      { output: { id: '3', re: 'x', ty: 'Text', to: 'c' } },
    );
  });
});

