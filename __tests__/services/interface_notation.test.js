import { extract, compile } from '../../index.js';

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

describe('props and cells — validation', () => {
  it('a prop can be read', () => {
    expect(() => compile(extract(`
      use Remote = "./remote" as { count Integer }
      @go = { n Integer = Remote.count(); return n }
    `).ast)).not.toThrow();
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

  // That it can't be subscribed to is a front test (interface_notation.front.test.js).
  it('a write-only cell can be set', () => {
    expect(() => compile(extract(`
      use Remote = "./remote" as { set label (Text) }
      @go. = { Remote.label <- "x" }
    `).ast)).not.toThrow();
  });

  const shapes = {
    ':Box': {
      public: { $new: ['=f', { re: ['&', ':Box'], writes: false }] },
      instance: {
        public: { total: ['=f', { re: 'Integer', writes: false }], slot: ['=f', { re: 'Integer', writes: false }] },
        ':slot': {
          public: {
            $get: ['=f', { re: 'Integer', writes: false }],
            $set: ['=f', { args: 'Integer', writes: true }],
          },
        },
        ':label': { public: { $set: ['=f', { args: 'Text', writes: true }] } },
      },
    },
  };

  it('a read-only class field can be read', () => {
    expect(() => compile(extract(`
      use Shapes::Box
      @go = { b = Box(); n Integer = b.total(); return n }
    `).ast, { remotes: [{ path: 'Shapes', service: shapes }], })).not.toThrow();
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

  it('header dependency in a whole-file actor { … }', () => {
    expect(() => compile(extract(`actor {
  use Thing = "./thing" as (a: Integer) -> *{ get () -> (value: Integer) }
  t = Thing(a: 1)
  @go = { :value Integer = t.get(); return :value }
}
`).ast)).not.toThrow();
  });

  it('coercion: x = Dep as (params) -> *{ iface }', () => {
    expect(() => compile(extract(`use Thing = "./thing"
Coerced = Thing as (a: Integer) -> *{ get () -> (value: Integer) }
@go = () -> 1
`).ast)).not.toThrow();
  });

});

