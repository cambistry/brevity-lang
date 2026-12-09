import { extract } from '../../index.js';
import { expectBehavior, compileSource } from '../helpers.js';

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

  it('a default is of its field\'s type', () => {
    expect(() => compileSource(`
      term Prefs(size: Integer = "big")
      @go = () -> 1
    `)).toThrow("'term Prefs': field 'size''s default isn't an Integer");
  });

  it('a default is a literal', () => {
    expect(() => compileSource(`
      term Prefs(size: Integer = 1 + 2)
      @go = () -> 1
    `)).toThrow("A field's default is a literal (line 2)");
  });

  it('no field is marked optional but by its default', () => {
    expect(() => compileSource(`
      term Prefs(? size: Integer)
      @go = () -> 1
    `)).toThrow();
  });
});

describe('type defaults — construction', () => {
  it('a field with no default is given', () => {
    expect(() => compileSource(`
      term User(Text, nickname: Text?)
      @go = {
        u = User()
        return result: 1
      }
    `)).toThrow();
  });

  const script = `
    term Prefs(Text = "plain", size: Integer = 12, note: Text?)
    @omitted = () -> {
      p = Prefs()
      style, ... = ...p
      s Text = style
      z Integer = p.size
      n Text = p.note ?? "none"
      return s: s, z: z, n: n
    }
    @given = () -> {
      p = Prefs("bold", size: 9, note: "x")
      style, ... = ...p
      s Text = style
      z Integer = p.size
      n Text = p.note ?? "none"
      return s: s, z: z, n: n
    }
    @whole = () -> Prefs(size: 3)
    @same = () -> result: Prefs() == Prefs("plain", size: 12, note: null)

    term Game(Boolean?, turn: Integer?)
    @valuePresent = () -> result: (Game(true, turn: 5).turn ?? 0)
    @valueOmitted = () -> result: (Game(true).turn ?? 99)
    @isPresent = () -> result: (Game(true, turn: 5).turn)?
    @isAbsent = () -> result: (Game(true).turn)?
  `;

  it('an omitted field takes its default', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'omitted', from: 'c' } },
      { output: { id: '1', re: [{ s: 'plain', z: 12, n: 'none' }], ty: [{ s: 'Text', z: 'Integer', n: 'Text' }], to: 'c' } },
      { input: { id: '2', op: 'given', from: 'c' } },
      { output: { id: '2', re: [{ s: 'bold', z: 9, n: 'x' }], ty: [{ s: 'Text', z: 'Integer', n: 'Text' }], to: 'c' } },
    );
  });

  it('a value built with a default is whole (a null field sent as null), and the same as one given it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'whole', from: 'c' } },
      { output: { id: '1', re: [['plain', { size: 3, note: null }]], ty: [':Prefs'], to: 'c' } },
      { input: { id: '2', op: 'same', from: 'c' } },
      { output: { id: '2', re: [{ result: true }], ty: [{ result: 'Boolean' }], to: 'c' } },
    );
  });

  describe('type defaults — a nullable field\'s', () => {

    it('?? returns the value when given', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: 'valuePresent', from: 'c' } },
        { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 5 }], to: 'c' } },
      );
    });

    it('?? falls back when the field was omitted', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: 'valueOmitted', from: 'c' } },
        { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 99 }], to: 'c' } },
      );
    });

    it('(expr)? is true when given', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: 'isPresent', from: 'c' } },
        { output: { id: '1', 'ty': [{ result: 'Boolean' }], re: [{ result: true }], to: 'c' } },
      );
    });

    it('(expr)? is false when omitted', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: 'isAbsent', from: 'c' } },
        { output: { id: '1', 'ty': [{ result: 'Boolean' }], re: [{ result: false }], to: 'c' } },
      );
    });
  });
});

describe('a nullable param defaults to null', () => {
  const script = `
    greet = (name Text, title Text?, loud: Boolean?) -> {
      t = title ?? "friend"
      l = loud ?? false
      if l { return "HI #{t} #{name}" }
      "hi #{t} #{name}"
    }
    @short = () -> {
      v Text = greet("ann")
      return v
    }
    @long = () -> {
      v Text = greet("ann", "dr", loud: true)
      return v
    }
    @pub = (n Integer, m Integer?) -> result: n + (m ?? 10)

    term Meta(created: Text | null, commit: Text | null)
    term Doc(Text) {
      @meta = (d Doc) -> {
        t Text = ...d
        Meta(created: t, commit: null)
      }
      set @meta = (d Doc, m Meta) -> {
        Doc("#{Doc.head(m)}x")
      }
      @head = (m Meta) -> {
        created = if m.created == null { "" } else { "created: #{m.created}\\n" }
        commit = if m.commit == null { "" } else { "commit: #{m.commit}\\n" }
        "#{created}#{commit}"
      }
    }
    @write = () -> {
      doc Doc = Doc.meta(Doc("# a\\n"), Meta(created: "c"))
      t Text = ...doc
      return t
    }
  `;

  it('a function\'s, so a call may omit it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'short', from: 'c' } },
      { output: { id: '1', re: ['hi friend ann'], ty: ['Text'], to: 'c' } },
      { input: { id: '2', op: 'long', from: 'c' } },
      { output: { id: '2', re: ['HI dr ann'], ty: ['Text'], to: 'c' } },
    );
  });

  it('a public function\'s, so a request may omit it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[1], 'pub'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: [{ result: 11 }], ty: [{ result: 'Integer' }], to: 'c' } },
    );
  });

  it('not when a required positional follows it', () => {
    expect(() => compileSource(`
      f = (a Text?, b Integer) -> b
      @go = () -> { v Integer = f(1); return v }
    `)).toThrow();
  });

  // A view's setter takes its value in wire form, where a null field isn't sent: it reads it
  // as null again, its default.
  describe('type defaults — a null field through a view', () => {

    it('reads as null', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: 'write', from: 'c' } },
        { output: { id: '1', re: ['created: c\nx'], ty: ['Text'], to: 'c' } },
      );
    });
  });
});

describe('types show their optional fields bracketed', () => {
  it('a function type in source takes its optional inputs bracketed', () => {
    const { interface: iface } = extract(`
      term Btn(on: (Integer, [Text], k: Integer, [j: Boolean]) -> ())
    `);
    expect(iface.service.types[':Btn']).toEqual([{ on: ['%f', { args: ['Integer', ['%opt', 'Text'], { k: 'Integer', j: ['%opt', 'Boolean'] }], re: [], writes: false }] }]);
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

  it('in a message', () => {
    expect(() => compileSource(`
      term Btn(on: (Integer, [Text]) -> ())
      @go = () -> { b = Btn(on: 3); return 1 }
    `)).toThrow('(Integer, [Text]) -> ()');
  });
});

describe('type defaults — a named field typed by its default', () => {
  it('takes its default\'s type', () => {
    const { interface: iface } = extract(`
      term Prefs(Text = "plain", size: = 12, bold: = false)
    `);
    expect(iface.service.types).toEqual({ ':Prefs': [['%opt', 'Text'], { size: ['%opt', 'Integer'], bold: ['%opt', 'Boolean'] }] });
  });

  it('a null default gives no type', () => {
    expect(() => extract(`
      term Prefs(size: = null)
    `)).toThrow("Field 'size': a default of null gives no type — write 'size: Type = null' (line 2)");
  });
});
