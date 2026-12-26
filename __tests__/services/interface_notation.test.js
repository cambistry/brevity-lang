import { extract, compile } from '../../index.js';
import { parseInterface } from '../../src/parser_interface.js';
import { documentShape } from '../../src/service_doc.js';

// Service-document notation: every entry is a name, a space, and a
// definition — no entry colon, no `=` on types, one line per overload.
//
//   term Point(Integer, Integer)        value type declaration
//   my_func (Type) -> (Type)              function
//   Counter (k: Type) -> *{ … }           constructor (body always written)
//   set name (Type)                       write-only cell
//   cell *Type                            writable cell
//   cell &Type                            read-only cell
//   name Type                             prop (read-only, not a cell)

describe('service document — entry forms', () => {
  it('function: name (params) -> (returns)', () => {
    const p = parseInterface(`
      {
        add (a: Integer, b: Integer) -> (sum: Integer)
      }
    `);
    expect(p.add).toEqual([{
      params: [
        { name: 'a', type: 'Integer', positional: false },
        { name: 'b', type: 'Integer', positional: false },
      ],
      returns: [{ name: 'sum', type: 'Integer', positional: false }],
      effect: 'read',
    }]);
  });

  it('silent function: name. (params) => .', () => {
    const p = parseInterface('{ log! (Text) => . }');
    expect(p['log!']).toEqual([{ params: [{ name: null, type: 'Text', positional: true }], returns: null, effect: 'write', noReply: true }]);
  });

  it('the -> before a return is optional on input', () => {
    const withArrow = parseInterface(`
      { f (Integer) -> (Text)
        g. () => . }
    `);
    const without = parseInterface(`
      { f (Integer) (Text)
        g. () . }
    `);
    expect(without).toEqual(withArrow);
  });

  it('overloads: one line per overload, repeating the name', () => {
    const p = parseInterface(`
      {
        clone () -> (Node)
        clone (deep: Boolean) -> (Node)
      }
    `);
    expect(p.clone).toHaveLength(2);
    expect(p.clone[1].params).toEqual([{ name: 'deep', type: 'Boolean', positional: false }]);
  });

  it('constructor: Name (params) -> *{ members }', () => {
    const p = parseInterface(`{
      Counter (start: Integer) -> *{
        inc! () => .
        get () -> (value: Integer)
      }
    }`);
    expect(p.__types.Counter.initParams).toEqual([{ name: 'start', type: 'Integer', positional: false }]);
    expect(p.__types.Counter.functions.map(f => f.name)).toEqual(['inc!', 'get']);
  });

  it('constructor: the -> before *{ is optional on input', () => {
    const p = parseInterface('{ Box (Integer) -> *{ get () -> (Integer) } }');
    expect(p.__types.Box.functions.map(f => f.name)).toEqual(['get']);
  });

  it('constructor with no members of its own: -> *{}', () => {
    const p = parseInterface('{ Text Node ^ *{} }');
    expect(p.__types.Text).toEqual({ effect: 'read', supertypes: [{ supertype: 'Node' }], initParams: [], functions: [], setters: [] });
  });

  it('value type declaration: term Name(fields)', () => {
    const p = parseInterface('{ term Point(Integer, y: Integer) }');
    expect(p.__typeDecls.Point.fields).toEqual([
      { type: 'TypeField', name: '0', paramType: 'Integer' },
      { type: 'TypeField', name: 'y', paramType: 'Integer', named: true },
    ]);
  });

  it('setter: set name (Type)', () => {
    const p = parseInterface('{ set label (Text) }');
    expect(p.__setters).toEqual([{ name: 'label', type: 'Text' }]);
    expect(p.label).toBeUndefined();
  });

  it('writable cell: name *Type — readable and settable', () => {
    const p = parseInterface('{ count *Integer }');
    expect(p.__fields.count).toEqual({ type: 'Integer', cell: true, readOnly: false });
    expect(p.count).toEqual([{ params: [], returns: [{ name: null, type: 'Integer', positional: true }] }]);
  });

  it('read-only cell: name &Type — readable, not settable', () => {
    const p = parseInterface(`
      { count &Integer
        names &List[Text] }
    `);
    expect(p.__fields).toEqual({
      count: { type: 'Integer', cell: true, readOnly: true },
      names: { type: 'List[Text]', cell: true, readOnly: true },
    });
    expect(p.count).toEqual([{ params: [], returns: [{ name: null, type: 'Integer', positional: true }] }]);
  });

  it('prop: name Type — an attribute, not a cell', () => {
    const p = parseInterface(`
      { count Integer
        names List[Text]
        parent Node | null }
    `);
    expect(p.__fields).toEqual({
      count: { type: 'Integer', cell: false, readOnly: true },
      names: { type: 'List[Text]', cell: false, readOnly: true },
      parent: { type: 'Node | null', cell: false, readOnly: true },
    });
    expect(p.count).toEqual([{ params: [], returns: [{ name: null, type: 'Integer', positional: true }] }]);
  });

  it('setter: set name (Type) is a write-only cell', () => {
    const p = parseInterface('{ set label (Text) }');
    expect(p.__fields.label).toEqual({ type: 'Text', cell: true, writeOnly: true });
  });

  it('fields inside a constructor: getter, plus setter for a * cell', () => {
    const p = parseInterface(`
      { Box () -> *{
        total Integer
        seen &Integer
        slot *Integer
        set label (Text)
      } }
    `);
    expect(p.__types.Box.functions.map(f => f.name)).toEqual(['total', 'seen', 'slot']);
    expect(p.__types.Box.setters).toEqual([{ name: 'slot', type: 'Integer' }, { name: 'label', type: 'Text' }]);
    expect(p.__types.Box.fields).toEqual({
      total: { type: 'Integer', cell: false, readOnly: true },
      seen: { type: 'Integer', cell: true, readOnly: true },
      slot: { type: 'Integer', cell: true, readOnly: false },
      label: { type: 'Text', cell: true, writeOnly: true },
    });
  });

  it('entries may be comma-separated', () => {
    const p = parseInterface('{ val *Integer, get () -> (Integer), set name (Text) }');
    expect(Object.keys(p).sort()).toEqual(['__fields', '__setters', 'get', 'val']);
    expect(Object.keys(p.__fields).sort()).toEqual(['name', 'val']);
  });

  it('names may end in ? or !', () => {
    const p = parseInterface(`
      { empty? () -> (Boolean)
        clear! () => . }
    `);
    expect(p['empty?']).toHaveLength(1);
    expect(p['clear!']).toHaveLength(1);
  });

  it('...Parent spread markers are ignored', () => {
    const p = parseInterface(`
      { U T ^ *{
        ...T
        b () -> (Integer)
      } }
    `);
    expect(p.__types.U.functions.map(f => f.name)).toEqual(['b']);
  });

  it('whitespace between name and definition is free', () => {
    expect(parseInterface('{ f(Integer) -> (Text) }')).toEqual(parseInterface('{ f   (Integer) -> (Text) }'));
  });
});

describe('service document — invalid forms are rejected', () => {
  it('::Name (…) is not an entry', () => {
    expect(() => parseInterface('{ ::Point (x Integer) }')).toThrow(/^Unrecognized interface entry '::Point \(x Integer\)'$/);
  });

  it('constructor without a body', () => {
    expect(() => parseInterface('{ Text (Node) }')).toThrow(/missing return.*'\(params\) -> \*\{ … \}'/);
  });

  it('duplicate constructor', () => {
    expect(() => parseInterface(`
      { A () -> *{}
        A (Integer) -> *{} }
    `)).toThrow(/more than once/);
  });

  it('a return that is no return form', () => {
    expect(() => parseInterface('{ size () -> Integer }')).toThrow("Interface entry 'size': unexpected 'Integer'");
  });

  it('a definition that is no type', () => {
    expect(() => parseInterface('{ val: *Integer }')).toThrow("Interface entry 'val': Expected type name, got COLON");
  });
});

describe('service document — emitted form', () => {
  it('constructor with no members emits -> *{}', () => {
    const { interface: iface } = extract(`
      @Empty = (x: Integer) -> *{}
    `);
    expect(iface.service).toEqual({
      ':Empty': {
        public: { $new: [{ args: [{ x: 'Integer' }], re: [':Empty'], writes: false }] },
        instance: {},
      },
    });
  });

  it('overloads emit one line each', () => {
    const { interface: iface } = extract(`
      @notify. = (msg: Integer) -> ...
      @notify = (msg: Text) -> ack: "ok"
    `);
    expect(iface.service).toEqual({
      public: {
        'notify.': [{ args: [{ msg: 'Integer' }], writes: true }],
        notify: [{ args: [{ msg: 'Text' }], re: [{ ack: 'Text' }], writes: false }],
      },
    });
  });

  it('emitted document parses back', () => {
    const { interface: iface } = extract(`
      term Point(Integer, Integer)
      @val *Integer = 0
      @Counter = (start: Integer) -> *{
        @get = () -> value: start as Integer
      }
      @add = (a: Integer, b: Integer) -> sum: (a + b) as Integer
    `);
    const p = documentShape(iface.service);
    expect(Object.keys(p.__typeDecls)).toEqual(['Point']);
    expect(p.__fields.val).toEqual({ typeEnc: 'Integer', cell: true, readOnly: false });
    expect(p.__types.Counter.functions.map(f => f.name)).toEqual(['get']);
    expect(p.add[0].returns).toEqual([{ name: 'sum', typeEnc: 'Integer', positional: false }]);
  });

  it('a public cell with no setter emits &, and round-trips', () => {
    const { interface: iface } = extract(`
      @names *List[Text] = []
      @val *Integer = 0
    `);
    expect(iface.service).toEqual({
      public: {
        names: [{ re: [['%t', 'List', ['Text']]], writes: false }],
        val: [{ re: ['Integer'], writes: false }],
      },
      ':names': { public: { $get: [{ re: [['%t', 'List', ['Text']]], writes: false }] } },
      ':val': {
        public: { $get: [{ re: ['Integer'], writes: false }], $set: [{ args: ['Integer'], writes: true }] },
      },
    });
    expect(documentShape(iface.service).__fields).toEqual({
      names: { typeEnc: ['%t', 'List', ['Text']], cell: true, readOnly: true },
      val: { typeEnc: 'Integer', cell: true, readOnly: false },
    });
  });

  it('a class\'s public cells emit as cells, and its published params as props', () => {
    const { interface: iface } = extract(`
      @Box = (@start Integer) -> *{
        @slot *Integer = 0
        @names *List[Text] = []
        @get = () -> value: start as Integer
      }
    `);
    expect(iface.service).toEqual({
      ':Box': {
        public: { $new: [{ args: ['Integer'], re: [':Box'], writes: false }] },
        instance: {
          public: {
            start: [{ re: ['Integer'], writes: false }],
            slot: [{ re: ['Integer'], writes: false }],
            names: [{ re: [['%t', 'List', ['Text']]], writes: false }],
            get: [{ re: [{ value: 'Integer' }], writes: false }],
          },
          ':slot': {
            public: {
              $get: [{ re: ['Integer'], writes: false }],
              $set: [{ args: ['Integer'], writes: true }],
            },
          },
          ':names': { public: { $get: [{ re: [['%t', 'List', ['Text']]], writes: false }] } },
        },
      },
    });
    // A positional param has no name in the document, so its prop reads back as an op.
    expect(documentShape(iface.service).__types.Box.fields).toEqual({
      slot: { typeEnc: 'Integer', cell: true, readOnly: false },
      names: { typeEnc: ['%t', 'List', ['Text']], cell: true, readOnly: true },
    });
  });
});

describe('props and cells — validation', () => {
  it('a prop can be read', () => {
    expect(() => compile(extract(`
      use Remote = "./remote" as { count Integer }
      @go = { n Integer = Remote.count(); return n }
    `).ast)).not.toThrow();
  });

  it('a prop cannot be subscribed to', () => {
    expect(() => compile(extract(`
      use Remote = "./remote" as { count Integer }
      @go. = { sub Remote.count, (v) -> { . } }
    `).ast))
      .toThrow(/'Remote.count' is a prop, not an address, so it can't be subscribed to \(a live read-only member is a cell: 'count &Integer'\)/);
  });

  it('a prop cannot be set', () => {
    expect(() => compile(extract(`
      use Remote = "./remote" as { count Integer }
      @go. = { Remote.count <- 5 }
    `).ast))
      .toThrow(/'Remote.count' is a prop, not an address, so it can't be set/);
  });

  it('a & cell can be read and subscribed to', () => {
    expect(() => compile(extract(`
      use Remote = "./remote" as { count &Integer }
      @go. = { sub Remote.count, (v) -> { . } }
    `).ast)).not.toThrow();
    expect(() => compile(extract(`
      use Remote = "./remote" as { count &Integer }
      @go = { n Integer = Remote.count(); return n }
    `).ast)).not.toThrow();
  });

  it('a & cell cannot be set', () => {
    expect(() => compile(extract(`
      use Remote = "./remote" as { count &Integer }
      @go. = { Remote.count <- 5 }
    `).ast))
      .toThrow(/'Remote.count' is a read-only cell \('count &Integer'\)/);
  });

  it('a * cell can be read, subscribed to and set', () => {
    expect(() => compile(extract(`
      use Remote = "./remote" as { count *Integer }
      @go. = { Remote.count <- 5 }
    `).ast)).not.toThrow();
    expect(() => compile(extract(`
      use Remote = "./remote" as { count *Integer }
      @go. = { sub Remote.count, (v) -> { . } }
    `).ast)).not.toThrow();
    expect(() => compile(extract(`
      use Remote = "./remote" as { count *Integer }
      @go = { n Integer = Remote.count(); return n }
    `).ast)).not.toThrow();
  });

  it('a write-only cell can be set, not subscribed to', () => {
    expect(() => compile(extract(`
      use Remote = "./remote" as { set label (Text) }
      @go. = { Remote.label <- "x" }
    `).ast)).not.toThrow();
    expect(() => compile(extract(`
      use Remote = "./remote" as { set label (Text) }
      @go. = { sub Remote.label, (v) -> { . } }
    `).ast))
      .toThrow(/'Remote.label' is a write-only cell, so it can't be subscribed to/);
  });

  const shapes = {
    ':Box': {
      public: { $new: [{ re: [':Box'], writes: false }] },
      instance: {
        public: { total: [{ re: ['Integer'], writes: false }], slot: [{ re: ['Integer'], writes: false }] },
        ':slot': {
          public: {
            $get: [{ re: ['Integer'], writes: false }],
            $set: [{ args: ['Integer'], writes: true }],
          },
        },
        ':label': { public: { $set: [{ args: ['Text'], writes: true }] } },
      },
    },
  };

  it('a read-only class field can be read', () => {
    expect(() => compile(extract(`
      use Shapes::Box
      @go = { b = Box(); n Integer = b.total(); return n }
    `).ast, { remotes: [{ path: 'Shapes', service: shapes }], })).not.toThrow();
  });

  it('a read-only class field cannot be set', () => {
    expect(() => compile(extract(`
      use Shapes::Box
      @go. = { b = Box(); b.total <- 5 }
    `).ast, { remotes: [{ path: 'Shapes', service: shapes }], }))
      .toThrow(/'Box' has no settable field 'total' \(available: label, slot\)/);
  });

  it('ref-cell and set-declared class fields can be set', () => {
    expect(() => compile(extract(`
      use Shapes::Box
      @go. = { b = Box(); b.slot <- 5 }
    `).ast, { remotes: [{ path: 'Shapes', service: shapes }], })).not.toThrow();
    expect(() => compile(extract(`
      use Shapes::Box
      @go. = { b = Box(); b.label <- "x" }
    `).ast, { remotes: [{ path: 'Shapes', service: shapes }], })).not.toThrow();
  });
});

describe('constructor profiles in source', () => {
  it('header dependency: (Alias) (params) -> *{ iface }, arrow optional', () => {
    const withArrow = extract(`
      use Thing = "./thing" as (a: Integer) -> *{ get () -> (value: Integer) }
      @go = () -> 1
    `).ast.dependencies[0];
    expect(withArrow.constructorParams).toEqual([expect.objectContaining({ name: 'a', typeEnc: 'Integer' })]);
    expect(parseInterface(withArrow.interface).get).toHaveLength(1);

    const withoutArrow = extract(`
      use Thing = "./thing" as (a: Integer) -> *{ get () -> (value: Integer) }
      @go = () -> 1
    `).ast.dependencies[0];
    expect(withoutArrow.constructorParams).toEqual([expect.objectContaining({ name: 'a', typeEnc: 'Integer' })]);
    expect(parseInterface(withoutArrow.interface).get).toHaveLength(1);
  });

  it('header dependency in a whole-file actor { … }', () => {
    expect(() => compile(extract(`actor {
  use Thing = "./thing" as (a: Integer) -> *{ get () -> (value: Integer) }
  t = Thing(a: 1)
  @go = { :value Integer = t.get(); return :value }
}
`).ast)).not.toThrow();
  });

  it('header dependency: multi-line iface with a nested constructor body', () => {
    const { ast } = extract(`use Lib = "./lib" as {
  term Point(Integer, Integer)
  Counter (start: Integer) -> *{
    get () -> (value: Integer)
    slot *Integer
  }
  ping. () => .
}
@go = () -> 1
`);
    const p = parseInterface(ast.dependencies[0].interface);
    expect(Object.keys(p.__typeDecls)).toEqual(['Point']);
    expect(p.__types.Counter.functions.map(f => f.name)).toEqual(['get', 'slot']);
    expect(p['ping.']).toHaveLength(1);
  });

  it('coercion: x = Dep as (params) -> *{ iface }', () => {
    expect(() => compile(extract(`use Thing = "./thing"
Coerced = Thing as (a: Integer) -> *{ get () -> (value: Integer) }
@go = () -> 1
`).ast)).not.toThrow();
  });

  it('::Name (…) in source is unrecognized syntax', () => {
    expect(() => extract(`
      ::Point (x Integer, y Integer)
      @go = () -> 1
    `)).toThrow(/^Unexpected '::' \(line \d+\)$/);
  });

  it('lineal value type declaration: term Name then fields', () => {
    const { ast } = extract(`
      term Point
        Integer
        y: Integer

      @go = () -> 1
    `);
    expect(ast.types[0].fields.map(f => f.name)).toEqual(['0', 'y']);
  });
});

describe('file-level params — function-typed', () => {
  it('named: cb: (s: Integer) => .', () => {
    const { ast } = extract(`
      *(
        cb: (s: Integer) => .
      ) -->
      @go. = { cb(s: 1) }
    `);
    expect(ast.dependencies).toEqual([
      { type: 'FileParam', name: 'cb', paramTypeEnc: ['%f', { args: [{ s: 'Integer' }], writes: true }], positional: false },
    ]);
  });

  it('positional: cb (s: Integer) => .', () => {
    const { ast } = extract(`
      *(
        cb (s: Integer) => .
      ) -->
      @go. = { cb(s: 1) }
    `);
    expect(ast.dependencies).toEqual([
      { type: 'FileParam', name: 'cb', paramTypeEnc: ['%f', { args: [{ s: 'Integer' }], writes: true }], positional: true },
    ]);
  });
});

describe('service document — param and return fields', () => {
  it('a :: qualifier in a positional type is not a label', () => {
    const p = parseInterface(`
      { make () -> (Geom::Point)
        move. (p: Geom::Point) => . }
    `);
    expect(p.make[0].returns).toEqual([{ name: null, type: 'Geom::Point', positional: true }]);
    expect(p['move.'][0].params).toEqual([{ name: 'p', type: 'Geom::Point', positional: false }]);
  });

  it('`:name` in a param list is not a param', () => {
    expect(() => parseInterface('{ first (:selector Text) -> (Element) }'))
      .toThrow("In '(:selector Text)': Expected type name, got SIGIL 'selector'");
  });

  it('a param type that does not parse', () => {
    expect(() => parseInterface('{ first (List[]) -> (Element) }')).toThrow("In '(List[])': Expected type name, got RBRACKET");
  });

  it('a return type that does not parse', () => {
    expect(() => parseInterface('{ first (Text) -> (Element Element) }')).toThrow("In '(Element Element)': Unexpected token in a type: IDENT 'Element'");
  });

  it('a setter type that does not parse', () => {
    expect(() => parseInterface('{ set label (Text |) }')).toThrow("Interface entry 'set label': Unexpected token in a type: PIPE");
  });
});
