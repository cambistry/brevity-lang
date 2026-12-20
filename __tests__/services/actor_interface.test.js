import { extract } from '../../index.js';
import { parseInterface } from '../../src/parser_interface.js';
import { documentShape } from '../../src/service_doc.js';
import { compileSource } from '../helpers.js';

// ── Single public class — basic actor interfaces ─────────────────────────────

describe('class interface — basic', () => {
  it('no-param class with one method', () => {
    const { interface: iface } = extract(`
      @Greeter = () -> *{
        @hello = () -> greeting: "hi"
      }
    `);
    expect(iface.service).toEqual(
      {
        ':Greeter': {
          public: { $new: [{ re: [':Greeter'], writes: false }] },
          instance: { public: { hello: [{ re: [{ greeting: 'Text' }], writes: false }] } },
        },
      },
    );
  });

  it('single named param', () => {
    const { interface: iface } = extract(`
      @Document = (content: Text) -> *{
        @body = () -> content as Text
      }
    `);
    expect(iface.service).toEqual(
      {
        ':Document': {
          public: { $new: [{ args: [{ content: 'Text' }], re: [':Document'], writes: false }] },
          instance: { public: { body: [{ re: ['Text'], writes: false }] } },
        },
      },
    );
  });

  it('single positional param', () => {
    const { interface: iface } = extract(`
      @Wrapper = (n Integer) -> *{
        @get = () -> value: n as Integer
      }
    `);
    expect(iface.service).toEqual(
      {
        ':Wrapper': {
          public: { $new: [{ args: ['Integer'], re: [':Wrapper'], writes: false }] },
          instance: { public: { get: [{ re: [{ value: 'Integer' }], writes: false }] } },
        },
      },
    );
  });

  it('multiple params', () => {
    const { interface: iface } = extract(`
      @Pair = (a Integer, b Integer) -> *{
        @sum = () -> total: (a + b) as Integer
      }
    `);
    expect(iface.service).toEqual(
      {
        ':Pair': {
          public: { $new: [{ args: ['Integer', 'Integer'], re: [':Pair'], writes: false }] },
          instance: { public: { sum: [{ re: [{ total: 'Integer' }], writes: false }] } },
        },
      },
    );
  });
});

// ── Actor interface — varied method signatures ───────────────────────────────

describe('class interface — actor methods', () => {
  it('method with args', () => {
    const { interface: iface } = extract(`
      @Search = (corpus: Text) -> *{
        @find = (query: Text) -> result: "found"
      }
    `);
    expect(iface.service).toEqual(
      {
        ':Search': {
          public: { $new: [{ args: [{ corpus: 'Text' }], re: [':Search'], writes: false }] },
          instance: {
            public: { find: [{ args: [{ query: 'Text' }], re: [{ result: 'Text' }], writes: false }] },
          },
        },
      },
    );
  });

  it('silent method', () => {
    const { interface: iface } = extract(`
      @Logger = () -> *{
        @log. = (msg: Text) -> {}
      }
    `);
    expect(iface.service).toEqual(
      {
        ':Logger': {
          public: { $new: [{ re: [':Logger'], writes: false }] },
          instance: { public: { 'log.': [{ args: [{ msg: 'Text' }], writes: true }] } },
        },
      },
    );
  });

  it('multiple methods in order', () => {
    const { interface: iface } = extract(`
      @Document = (content: Text) -> *{
        @title = () -> "untitled"
        @body = () -> content as Text
        @index_of = (match: Text) -> pos: 0 as Integer
      }
    `);
    expect(iface.service).toEqual(
      {
        ':Document': {
          public: { $new: [{ args: [{ content: 'Text' }], re: [':Document'], writes: false }] },
          instance: {
            public: {
              title: [{ re: ['Text'], writes: false }],
              body: [{ re: ['Text'], writes: false }],
              index_of: [{ args: [{ match: 'Text' }], re: [{ pos: 'Integer' }], writes: false }],
            },
          },
        },
      },
    );
  });

  it('no-arg method returning inferred type from class param', () => {
    const { interface: iface } = extract(`
      @Box = (value: Integer) -> *{
        @get = () -> value as Integer
      }
    `);
    expect(iface.service).toEqual(
      {
        ':Box': {
          public: { $new: [{ args: [{ value: 'Integer' }], re: [':Box'], writes: false }] },
          instance: { public: { get: [{ re: ['Integer'], writes: false }] } },
        },
      },
    );
  });
});

// ── Private actor methods excluded ───────────────────────────────────────────

describe('class interface — private methods excluded', () => {
  it('private method does not appear in actor interface', () => {
    const { interface: iface } = extract(`
      @Document = (content: Text) -> *{
        #helper = (t Text) -> r: t as Text
        @title = () -> #helper(content) as Text
      }
    `);
    expect(iface.service).toEqual(
      {
        ':Document': {
          public: { $new: [{ args: [{ content: 'Text' }], re: [':Document'], writes: false }] },
          instance: { public: { title: [{ re: ['Text'], writes: false }] } },
        },
      },
    );
  });
});

// ── Class alongside file-level public functions ──────────────────────────────

describe('class interface — mixed with public functions', () => {
  it('class and public function in same file', () => {
    const { interface: iface } = extract(`
      @Document = (content: Text) -> *{
        @title = () -> "untitled"
        @body = () -> content as Text
        @index_of = (match: Text) -> pos: 0 as Integer
      }
      @publish. = (doc: @Document) -> {}
    `);
    expect(iface.service).toEqual(
      {
        public: { 'publish.': [{ args: [{ doc: ':Document' }], writes: true }] },
        ':Document': {
          public: { $new: [{ args: [{ content: 'Text' }], re: [':Document'], writes: false }] },
          instance: {
            public: {
              title: [{ re: ['Text'], writes: false }],
              body: [{ re: ['Text'], writes: false }],
              index_of: [{ args: [{ match: 'Text' }], re: [{ pos: 'Integer' }], writes: false }],
            },
          },
        },
      },
    );
  });

  it('public function before class', () => {
    const { interface: iface } = extract(`
      @ping = () -> 1
      @Counter = (start Integer) -> *{
        @get = () -> value: start as Integer
      }
    `);
    expect(iface.service).toEqual(
      {
        public: { ping: [{ re: ['Integer'], writes: false }] },
        ':Counter': {
          public: { $new: [{ args: ['Integer'], re: [':Counter'], writes: false }] },
          instance: { public: { get: [{ re: [{ value: 'Integer' }], writes: false }] } },
        },
      },
    );
  });

  it('multiple classes', () => {
    const { interface: iface } = extract(`
      @Point = (x Integer, y Integer) -> *{
        @sum = () -> total: (x + y) as Integer
      }
      @Label = (text: Text) -> *{
        @get = () -> text as Text
      }
    `);
    expect(iface.service).toEqual(
      {
        ':Point': {
          public: { $new: [{ args: ['Integer', 'Integer'], re: [':Point'], writes: false }] },
          instance: { public: { sum: [{ re: [{ total: 'Integer' }], writes: false }] } },
        },
        ':Label': {
          public: { $new: [{ args: [{ text: 'Text' }], re: [':Label'], writes: false }] },
          instance: { public: { get: [{ re: ['Text'], writes: false }] } },
        },
      },
    );
  });
});

// ── Private classes excluded ─────────────────────────────────────────────────

describe('class interface — private classes excluded', () => {
  const { interface: iface } = extract(`
    Helper = (n Integer) -> *{
      @get = () -> value: n as Integer
      @use = () -> value: "shadowed"
      @count *Integer = 0
    }
    @Shown = () -> *{
      @show = () -> value: 1 as Integer
    }
    @use = () -->
      h = Helper(5)
      :value Integer = h.get()
      return :value as Integer
    end @use
  `);

  it('leaves out a private class and its members, keeping public entries', () => {
    expect(iface.service).toEqual(
      {
        public: { use: [{ re: [{ value: 'Integer' }], writes: false }] },
        ':Shown': {
          public: { $new: [{ re: [':Shown'], writes: false }] },
          instance: { public: { show: [{ re: [{ value: 'Integer' }], writes: false }] } },
        },
      },
    );
  });
});

// ── Class interface — optional params ────────────────────────────────────────

describe('class interface — optional params', () => {
  it('positional optional shows ? Type', () => {
    const { interface: iface } = extract(`
      @Counter = (start Integer = 0) -> *{
        @get = () -> value: start as Integer
      }
    `);
    expect(iface.service).toEqual(
      {
        ':Counter': {
          public: { $new: [{ args: [['%opt', 'Integer']], re: [':Counter'], writes: false }] },
          instance: { public: { get: [{ re: [{ value: 'Integer' }], writes: false }] } },
        },
      },
    );
  });

  it('named optional shows ? name: Type', () => {
    const { interface: iface } = extract(`
      @Config = (label: Text = "default") -> *{
        @get = () -> label as Text
      }
    `);
    expect(iface.service).toEqual(
      {
        ':Config': {
          public: { $new: [{ args: [{ label: ['%opt', 'Text'] }], re: [':Config'], writes: false }] },
          instance: { public: { get: [{ re: ['Text'], writes: false }] } },
        },
      },
    );
  });

  it('mixed required and optional params', () => {
    const { interface: iface } = extract(`
      @Pair = (a Integer, b Integer = 0) -> *{
        @sum = () -> total: (a + b) as Integer
      }
    `);
    expect(iface.service).toEqual(
      {
        ':Pair': {
          public: { $new: [{ args: ['Integer', ['%opt', 'Integer']], re: [':Pair'], writes: false }] },
          instance: { public: { sum: [{ re: [{ total: 'Integer' }], writes: false }] } },
        },
      },
    );
  });

  it('inferred type from default shows in interface', () => {
    const { interface: iface } = extract(`
      @Box = (value=42) -> *{
        @get = () -> value as Integer
      }
    `);
    expect(iface.service).toEqual(
      {
        ':Box': {
          public: { $new: [{ args: [['%opt', 'Integer']], re: [':Box'], writes: false }] },
          instance: { public: { get: [{ re: ['Integer'], writes: false }] } },
        },
      },
    );
  });

  it('actor method with optional arg', () => {
    const { interface: iface } = extract(`
      @Store = () -> *{
        @get = (key: Text, fallback: Text = "none") -> value: "found"
      }
    `);
    expect(iface.service).toEqual(
      {
        ':Store': {
          public: { $new: [{ re: [':Store'], writes: false }] },
          instance: {
            public: {
              get: [
                {
                  args: [{ key: 'Text', fallback: ['%opt', 'Text'] }],
                  re: [{ value: 'Text' }],
                  writes: false,
                },
              ],
            },
          },
        },
      },
    );
  });

  it('all-optional class params', () => {
    const { interface: iface } = extract(`
      @Defaults = (x=10, y=20) -> *{
        @sum = () -> total: (x + y) as Integer
      }
    `);
    expect(iface.service).toEqual(
      {
        ':Defaults': {
          public: {
            $new: [
              {
                args: [['%opt', 'Integer'], ['%opt', 'Integer']],
                re: [':Defaults'],
                writes: false,
              },
            ],
          },
          instance: { public: { sum: [{ re: [{ total: 'Integer' }], writes: false }] } },
        },
      },
    );
  });
});

// ── Class interface — imported type address resolution ──────────────────────

describe('class interface — imported type address resolution', () => {
  it('class param of imported type renders as backtick address', () => {
    const { interface: iface } = extract(`
      use Item = "/models/item"

      @Wrapper = (item: Item) -> *{
        @get = () -> item as Item
      }
    `);
    expect(iface.service).toEqual(
      {
        ':Wrapper': {
          public: { $new: [{ args: [{ item: '/models/item' }], re: [':Wrapper'], writes: false }] },
          instance: { public: { get: [{ re: ['/models/item'], writes: false }] } },
        },
      },
    );
  });

  it('actor method returning imported type', () => {
    const { interface: iface } = extract(`
      use Pair = "/models/pair"

      @Factory = () -> *{
        @make = () -> Pair(key: "a", value: "b") as Pair
      }
    `);
    expect(iface.service).toEqual(
      {
        ':Factory': {
          public: { $new: [{ re: [':Factory'], writes: false }] },
          instance: { public: { make: [{ re: ['/models/pair'], writes: false }] } },
        },
      },
    );
  });

  it('actor method accepting imported type as parameter', () => {
    const { interface: iface } = extract(`
      use Item = "/models/item"

      @Processor = () -> *{
        @handle. = (item: Item) -> {}
      }
    `);
    expect(iface.service).toEqual(
      {
        ':Processor': {
          public: { $new: [{ re: [':Processor'], writes: false }] },
          instance: { public: { 'handle.': [{ args: [{ item: '/models/item' }], writes: true }] } },
        },
      },
    );
  });
});

// ── `!` classes and return paths ─────────────────────────────────────────────

describe('class interface — a class named with `!`', () => {
  const source = `
    use Svc
    @W! = () -> *{
      Svc.ping!()
      @get = { return 1 }
    }
  `;

  it('shows the name callers write, and a writing arrow', () => {
    expect(extract(source).interface.service).toEqual({
      ':W!': {
        public: { $new: [{ re: [':W!'], writes: true }] },
        instance: { public: { get: [{ re: ['Integer'], writes: false }] } },
      },
    });
  });

  it('reads back with its name and effect', () => {
    const W = documentShape(extract(source).interface.service).__types['W!'];
    expect(W.effect).toBe('write');
    expect(W.functions.map(f => f.name)).toEqual(['get']);
  });

  it('a class without `!` stays a read', () => {
    const doc = extract(`
      @W = () -> *{
        @get = { return 1 }
      }
    `).interface.service;
    expect(doc).toEqual({
      ':W': {
        public: { $new: [{ re: [':W'], writes: false }] },
        instance: { public: { get: [{ re: ['Integer'], writes: false }] } },
      },
    });
    expect(documentShape(doc).__types.W.effect).toBe('read');
  });

  it('with no members of its own', () => {
    const doc = extract(`
      @E! = () -> *{}
    `).interface.service;
    expect(doc).toEqual({ ':E!': { public: { $new: [{ re: [':E!'], writes: true }] }, instance: {} } });
    expect(documentShape(doc).__types['E!'].effect).toBe('write');
  });

  it('a public subclass names its public `!` superclass', () => {
    const doc = extract(`
      @W! = () -> *{
        @get = { return 1 }
      }
      @S! = @W! ^ *{
        @h = { return 2 }
      }
    `).interface.service;
    expect(doc).toEqual({
      ':W!': {
        public: { $new: [{ re: [':W!'], writes: true }] },
        instance: { public: { get: [{ re: ['Integer'], writes: false }] } },
      },
      ':S!': {
        extends: [':W!'],
        public: { $new: [{ re: [':S!'], writes: true }] },
        instance: {
          public: { h: [{ re: ['Integer'], writes: false }], get: [{ re: ['Integer'], writes: false }] },
        },
      },
    });
    expect(documentShape(doc).__types['S!'].supertypes).toEqual([{ supertype: 'W!' }]);
  });

  it('a private `!` superclass is stated in place', () => {
    expect(extract(`
      W! = () -> *{
        @get = { return 1 }
      }
      @S! = W! ^ *{
        @h = { return 2 }
      }
    `).interface.service)
      .toEqual({
        ':S!': {
          public: { $new: [{ re: [':S!'], writes: true }] },
          instance: {
            public: { get: [{ re: ['Integer'], writes: false }], h: [{ re: ['Integer'], writes: false }] },
          },
        },
      });
  });

  it('a private one isn\'t documented', () => {
    expect(extract(`
      W! = () -> *{
        @get = { return 1 }
      }
      @go = { return 1 }
    `).interface.service).toEqual({ public: { go: [{ re: ['Integer'], writes: false }] } });
  });

  // A class named with `!` has to write while constructing.

  it('the annotation is the class name without `!`', () => {
    expect(() => compileSource(`
      use Svc = "./svc" as {
        note. () => .
      }
      W! = () -> *{
        Svc.note...
        @get = { return 1 }
      }
      @go! = {
        x W = W!()
        n Integer = x.get()
        return n
      }
    `)).not.toThrow();
  });

  it('the annotation is checked against the class', () => {
    expect(() => compileSource(`
      W! = () -> *{
        @get = { return 1 }
      }
      @go! = {
        x W = W!()
        n Integer = x.nope()
        return n
      }
    `)).toThrow(/'W' has no method 'nope'/);
  });

  it('errors name the class, not an internal identifier', () => {
    expect(() => compileSource(`
      W! = () -> *{
        @get = { return 1 }
      }
      @go! = {
        x = W!()
        n Integer = x.nope()
        return n
      }
    `)).toThrow(/'W' has no method 'nope'/);
  });

  it('a type in a doc is the class name without `!`', () => {
    expect(extract(`
      W! = () -> *{
        @get = { return 1 }
      }
      @go = (w W) -> { return 1 }
    `).interface.service).toEqual({ public: { go: [{ args: ['W'], re: ['Integer'], writes: false }] } });
  });

  it('is constructed with its `!`', () => {
    expect(() => compileSource(`
      W! = () -> *{
        @get = { return 1 }
      }
      @go = {
        x = W()
        return 1
      }
    `)).toThrow(/'W' writes while constructing, so call it 'W!'/);
  });

  it('can\'t share a name with a class without one', () => {
    expect(() => compileSource(`
      W! = () -> *{}
      W = () -> *{}
      @go = { return 1 }
    `)).toThrow(/'W' and 'W!' are both declared/);
    expect(() => compileSource(`
      @W! = () -> *{}
      @W = () -> *{}
    `)).toThrow(/'@W' and '@W!' are both declared/);
  });

  it('is inherited from with its `!`', () => {
    expect(() => compileSource(`
      W! = () -> *{}
      S! = W ^ *{}
      @go = { return 1 }
    `)).toThrow(/'W' is named 'W!'/);
  });

  it('passes its effect to a subclass', () => {
    expect(() => compileSource(`
      use Svc = "./svc" as {
        note. () => .
      }
      W! = () -> *{
        Svc.note...
      }
      S = W! ^ *{}
      @go = { return 1 }
    `)).toThrow(/Class 'S' inherits from 'W!'.*must be named 'S!'/);
    expect(() => compileSource(`
      use Svc = "./svc" as {
        note. () => .
      }
      W! = () -> *{
        Svc.note...
      }
      S! = W! ^ *{}
      @go! = {
        S!()
      }
    `)).not.toThrow();
  });

  it('must write while constructing', () => {
    expect(() => compileSource(`
      W! = () -> *{
        @get = { return 1 }
      }
      @go = { return 1 }
    `)).toThrow(/Class 'W!' never writes while constructing, so it shouldn't be named with '!'/);
  });

  it('writing its own cells while constructing isn\'t a write', () => {
    expect(() => compileSource(`
      W! = () -> *{
        n *Integer = 0
        n <- 1
      }
      @go = { return 1 }
    `)).toThrow(/never writes while constructing/);
  });

  it('a subclass may be purer than a foreign parent\'s `!` member', () => {
    const docs = { remotes: [{ path: 'Svc', service: {
      ':Base': {
        public: { $new: [{ re: [':Base'], writes: false }] },
        instance: { public: { 'g!': [{ re: [':*'], writes: true }] } },
      },
    } }] };
    expect(() => compileSource(`
      use Svc
      C = Base ^ *{
        @g! = { return self }
      }
      @go = { return 1 }
    `, docs)).not.toThrow();
  });

  it('a doc\'s writing constructor passes its effect too', () => {
    expect(() => compileSource(`
      use Svc
      S = Base ^ *{}
      @go = { return 1 }
    `, { remotes: [{ path: 'Svc', service: { ':Base': { public: { $new: [{ re: [':Base'], writes: true }] }, instance: {} } } }] })).toThrow(/Class 'S' inherits from 'Base'/);
    expect(() => compileSource(`
      use Svc
      S = Base ^ *{}
      @go = { return 1 }
    `, { remotes: [{ path: 'Svc', service: { ':Base': { public: { $new: [{ re: [':Base'], writes: false }] }, instance: {} } } }] })).not.toThrow();
  });
});

describe('class interface — return paths', () => {
  it('a value and self show both, whichever comes first', () => {
    const expected = { public: { 'go!': [{ args: ['Boolean'], re: ['%or', 'Integer', ':*'], writes: true }] } };
    expect(extract(`
      n *Integer = 0
      @go! = (b Boolean) -> {
        n <- 1
        if b { return 1 }
        return self
      }
    `).interface.service).toEqual(expected);
    expect(extract(`
      n *Integer = 0
      @go! = (b Boolean) -> {
        n <- 1
        if b { return self }
        return 1
      }
    `).interface.service).toEqual(expected);
  });

  it('reads back with both outcomes', () => {
    const [sig] = documentShape(extract(`
      n *Integer = 0
      @go! = (b Boolean) -> {
        n <- 1
        if b { return 1 }
        return self
      }
    `).interface.service)['go!'];
    expect(sig.effect).toBe('write');
    expect(sig.returnsSelf).toBe(true);
    expect(sig.returns.map(r => r.typeEnc)).toEqual(['Integer']);
  });

  it('inside a class', () => {
    const doc = extract(`
      @C = () -> *{
        n *Integer = 0
        @go! = (b Boolean) -> {
          n <- 1
          if b { return 1 }
          return self
        }
      }
    `).interface.service;
    expect(doc).toEqual({
      ':C': {
        public: { $new: [{ re: [':C'], writes: false }] },
        instance: {
          public: {
            'go!': [
              {
                args: ['Boolean'],
                re: ['%or', 'Integer', ':*'],
                writes: true,
              },
            ],
          },
          protected: { '~n': [{ re: ['Integer'], writes: false }] },
          ':~n': {
            public: {
              $get: [{ re: ['Integer'], writes: false }],
              $set: [{ args: ['Integer'], writes: true }],
            },
          },
        },
      },
    });
    const [sig] = documentShape(doc).__types.C.functions;
    expect(sig.returnsSelf).toBe(true);
    expect(sig.returns.map(r => r.typeEnc)).toEqual(['Integer']);
  });

  it('a value returned only from branches is shown', () => {
    const doc = extract(`
      n *Integer = 0
      @go! = (b Boolean) -> {
        n <- 1
        if b { return 1 } else { return 2 }
      }
    `).interface.service;
    expect(doc).toEqual({ public: { 'go!': [{ args: ['Boolean'], re: ['Integer'], writes: true }] } });
    expect(documentShape(doc)['go!'][0].returnsSelf).toBeUndefined();
  });

  it('a local in a branch gives the value its type', () => {
    expect(extract(`
      n *Integer = 0
      @go! = (b Boolean) -> {
        n <- 1
        if b {
          x = 1
          return x
        }
        return self
      }
    `).interface.service).toEqual({
      public: {
        'go!': [{ args: ['Boolean'], re: ['%or', 'Integer', ':*'], writes: true }],
      },
    });
  });

  it('self on every path is self, in branches too', () => {
    const doc = extract(`
      n *Integer = 0
      @go! = (b Boolean) -> {
        if b { n <- 1 } else { n <- 2 }
      }
    `).interface.service;
    expect(doc).toEqual({ public: { 'go!': [{ args: ['Boolean'], re: [':*'], writes: true }] } });
    const [sig] = documentShape(doc)['go!'];
    expect(sig.returnsSelf).toBe(true);
    expect(sig.returns).toBeNull();
  });

  it('a nested function\'s return isn\'t one of these paths', () => {
    expect(extract(`
      n *Integer = 0
      @go! = {
        f = { return "x" }
        n <- 1
      }
    `).interface.service).toEqual({ public: { 'go!': [{ re: [':*'], writes: true }] } });
  });

  it('a read-only function can mix them as well', () => {
    expect(extract(`
      @go = (b Boolean) -> {
        if b { return 1 }
        return self
      }
    `).interface.service).toEqual({
      public: {
        go: [{ args: ['Boolean'], re: ['%or', 'Integer', ':*'], writes: false }],
      },
    });
  });

  it('a silent function stays silent with an early exit', () => {
    expect(extract(`
      n *Integer = 0
      @fire. = (b Boolean) -> {
        if b { return }
        n <- 1
      }
    `).interface.service).toEqual({ public: { 'fire.': [{ args: ['Boolean'], writes: true }] } });
  });

  it('other text after a return is still rejected', () => {
    expect(() => parseInterface('{ go! () => (Integer) | nope }')).toThrow(/unexpected text after return/);
  });

  it('a doc can state several shapes', () => {
    expect(parseInterface('{ go! () => (Integer) | (Text) }')['go!'][0]).toMatchObject({ returnAlternatives: [[{ type: 'Integer' }], [{ type: 'Text' }]] });
  });

  it('a function type can state both', () => {
    expect(extract(`
      @go = (f () => (Integer) | self) -> { return 1 }
    `).interface.service).toEqual({
      public: {
        go: [
          {
            args: [['%f', { re: ['%or', 'Integer', ':*'], writes: true }]],
            re: ['Integer'],
            writes: false,
          },
        ],
      },
    });
  });
});

describe('class interface — a read-only tail `if`', () => {
  it('shows the value its branches end in', () => {
    const doc = extract(`
      @f = (b Boolean) -> {
        if b { 1 } else { 2 }
      }
    `).interface.service;
    expect(doc).toEqual({ public: { f: [{ args: ['Boolean'], re: ['Integer'], writes: false }] } });
    expect(documentShape(doc).f[0].returns.map(r => r.typeEnc)).toEqual(['Integer']);
  });

  it('through `else if`, with a local in a branch', () => {
    expect(extract(`
      @f = (b Boolean) -> {
        if b {
          x = 1
          x
        } else if b { 2 } else { 3 }
      }
    `).interface.service).toEqual({ public: { f: [{ args: ['Boolean'], re: ['Integer'], writes: false }] } });
  });

  it('an `if` that isn\'t the tail returns nothing', () => {
    expect(extract(`
      @f = (b Boolean) -> {
        if b { 1 } else { 2 }
        return "x"
      }
    `).interface.service).toEqual({ public: { f: [{ args: ['Boolean'], re: ['Text'], writes: false }] } });
  });
});

describe('class interface — chaining on a mixed return', () => {
  const MIXED = { remotes: [{ path: 'Svc', service: {
    public: {
      'go!': [{ re: ['%or', 'Integer', ':*'], writes: true }],
      'next!': [{ re: [':*'], writes: true }],
    },
  } }] };

  it('is an error locally', () => {
    expect(() => compileSource(`C = () -> *{
      n *Integer = 0
      @go! = (b Boolean) -> {
        n <- 1
        if b { return 1 }
        return self
      }
      @get = { return n }
    }
    @run! = {
      v Integer = C().go!(true).get()
      return v
    }`)).toThrow(/'go!' returns a value here.*bind it first/);
  });

  it('is an error on a remote whose doc states it', () => {
    expect(() => compileSource(`
      use Svc
      @run! = { Svc.go!().next!() }
    `, MIXED)).toThrow(/'go!' returns a value here.*bind it first/);
  });

  it('is an error further along a remote chain', () => {
    expect(() => compileSource(`
      use Svc
      @run! = { Svc.next!().go!().next!() }
    `, MIXED)).toThrow(/'go!' returns a value here.*bind it first/);
  });

  it('is an error on a member with no call', () => {
    expect(() => compileSource(`
      use Svc
      @run! = {
        v Integer = Svc.go!().total
        return v
      }
    `, MIXED)).toThrow(/'go!' returns a value here.*bind it first/);
  });

  it('a mixed call can still be bound, or end a chain', () => {
    expect(() => compileSource(`
      use Svc
      @run! = {
        v = Svc.go!()
        Svc.next!().go!()
      }
    `, MIXED)).not.toThrow();
  });

  it('a remote that only returns self still chains', () => {
    expect(() => compileSource(`
      use Svc
      @run! = { Svc.next!().next!() }
    `, MIXED)).not.toThrow();
  });
});
