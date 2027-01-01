import { extract } from '../../index.js';
import { parseInterface } from '../../src/parser_interface.js';
import { documentShape } from '../../src/service_doc.js';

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
          public: { $new: ['=f', { re: ['&', ':Greeter'], writes: false }] },
          instance: { public: { hello: ['=f', { re: { greeting: 'Text' }, writes: false }] } },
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
          public: { $new: ['=f', { args: { content: 'Text' }, re: ['&', ':Document'], writes: false }] },
          instance: { public: { body: ['=f', { re: 'Text', writes: false }] } },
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
          public: { $new: ['=f', { args: 'Integer', re: ['&', ':Wrapper'], writes: false }] },
          instance: { public: { get: ['=f', { re: { value: 'Integer' }, writes: false }] } },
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
          public: { $new: ['=f', { args: ['=', 'Integer', 'Integer'], re: ['&', ':Pair'], writes: false }] },
          instance: { public: { sum: ['=f', { re: { total: 'Integer' }, writes: false }] } },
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
          public: { $new: ['=f', { args: { corpus: 'Text' }, re: ['&', ':Search'], writes: false }] },
          instance: {
            public: { find: ['=f', { args: { query: 'Text' }, re: { result: 'Text' }, writes: false }] },
          },
        },
      },
    );
  });

  it('silent method', () => {
    const { interface: iface } = extract(`
      @Logger = () -> *{
        @log. = (msg: Text) -> ...
      }
    `);
    expect(iface.service).toEqual(
      {
        ':Logger': {
          public: { $new: ['=f', { re: ['&', ':Logger'], writes: false }] },
          instance: { public: { 'log.': ['=f', { args: { msg: 'Text' }, writes: true }] } },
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
          public: { $new: ['=f', { args: { content: 'Text' }, re: ['&', ':Document'], writes: false }] },
          instance: {
            public: {
              title: ['=f', { re: 'Text', writes: false }],
              body: ['=f', { re: 'Text', writes: false }],
              index_of: ['=f', { args: { match: 'Text' }, re: { pos: 'Integer' }, writes: false }],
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
          public: { $new: ['=f', { args: { value: 'Integer' }, re: ['&', ':Box'], writes: false }] },
          instance: { public: { get: ['=f', { re: 'Integer', writes: false }] } },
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
          public: { $new: ['=f', { args: { content: 'Text' }, re: ['&', ':Document'], writes: false }] },
          instance: { public: { title: ['=f', { re: 'Text', writes: false }] } },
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
      @publish. = (doc: @Document) -> ...
    `);
    expect(iface.service).toEqual(
      {
        public: { 'publish.': ['=f', { args: { doc: ['&', ':Document'] }, writes: true }] },
        ':Document': {
          public: { $new: ['=f', { args: { content: 'Text' }, re: ['&', ':Document'], writes: false }] },
          instance: {
            public: {
              title: ['=f', { re: 'Text', writes: false }],
              body: ['=f', { re: 'Text', writes: false }],
              index_of: ['=f', { args: { match: 'Text' }, re: { pos: 'Integer' }, writes: false }],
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
        public: { ping: ['=f', { re: 'Integer', writes: false }] },
        ':Counter': {
          public: { $new: ['=f', { args: 'Integer', re: ['&', ':Counter'], writes: false }] },
          instance: { public: { get: ['=f', { re: { value: 'Integer' }, writes: false }] } },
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
          public: { $new: ['=f', { args: ['=', 'Integer', 'Integer'], re: ['&', ':Point'], writes: false }] },
          instance: { public: { sum: ['=f', { re: { total: 'Integer' }, writes: false }] } },
        },
        ':Label': {
          public: { $new: ['=f', { args: { text: 'Text' }, re: ['&', ':Label'], writes: false }] },
          instance: { public: { get: ['=f', { re: 'Text', writes: false }] } },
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
        public: { use: ['=f', { re: { value: 'Integer' }, writes: false }] },
        ':Shown': {
          public: { $new: ['=f', { re: ['&', ':Shown'], writes: false }] },
          instance: { public: { show: ['=f', { re: { value: 'Integer' }, writes: false }] } },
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
          public: { $new: ['=f', { args: ['=opt', 'Integer'], re: ['&', ':Counter'], writes: false }] },
          instance: { public: { get: ['=f', { re: { value: 'Integer' }, writes: false }] } },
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
          public: { $new: ['=f', { args: { label: ['=opt', 'Text'] }, re: ['&', ':Config'], writes: false }] },
          instance: { public: { get: ['=f', { re: 'Text', writes: false }] } },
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
          public: { $new: ['=f', { args: ['=', 'Integer', ['=opt', 'Integer']], re: ['&', ':Pair'], writes: false }] },
          instance: { public: { sum: ['=f', { re: { total: 'Integer' }, writes: false }] } },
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
          public: { $new: ['=f', { args: ['=opt', 'Integer'], re: ['&', ':Box'], writes: false }] },
          instance: { public: { get: ['=f', { re: 'Integer', writes: false }] } },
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
          public: { $new: ['=f', { re: ['&', ':Store'], writes: false }] },
          instance: {
            public: {
              get: ['=f',
                {
                  args: { key: 'Text', fallback: ['=opt', 'Text'] },
                  re: { value: 'Text' },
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
            $new: ['=f',
              {
                args: ['=', ['=opt', 'Integer'], ['=opt', 'Integer']],
                re: ['&', ':Defaults'],
                writes: false,
              },
            ],
          },
          instance: { public: { sum: ['=f', { re: { total: 'Integer' }, writes: false }] } },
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
          public: { $new: ['=f', { args: { item: '/models/item' }, re: ['&', ':Wrapper'], writes: false }] },
          instance: { public: { get: ['=f', { re: '/models/item', writes: false }] } },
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
          public: { $new: ['=f', { re: ['&', ':Factory'], writes: false }] },
          instance: { public: { make: ['=f', { re: '/models/pair', writes: false }] } },
        },
      },
    );
  });

  it('actor method accepting imported type as parameter', () => {
    const { interface: iface } = extract(`
      use Item = "/models/item"

      @Processor = () -> *{
        @handle. = (item: Item) -> ...
      }
    `);
    expect(iface.service).toEqual(
      {
        ':Processor': {
          public: { $new: ['=f', { re: ['&', ':Processor'], writes: false }] },
          instance: { public: { 'handle.': ['=f', { args: { item: '/models/item' }, writes: true }] } },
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
        public: { $new: ['=f', { re: ['&', ':W!'], writes: true }] },
        instance: { public: { get: ['=f', { re: 'Integer', writes: false }] } },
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
        public: { $new: ['=f', { re: ['&', ':W'], writes: false }] },
        instance: { public: { get: ['=f', { re: 'Integer', writes: false }] } },
      },
    });
    expect(documentShape(doc).__types.W.effect).toBe('read');
  });

  it('with no members of its own', () => {
    const doc = extract(`
      @E! = () -> *{}
    `).interface.service;
    expect(doc).toEqual({ ':E!': { public: { $new: ['=f', { re: ['&', ':E!'], writes: true }] }, instance: {} } });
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
        public: { $new: ['=f', { re: ['&', ':W!'], writes: true }] },
        instance: { public: { get: ['=f', { re: 'Integer', writes: false }] } },
      },
      ':S!': {
        extends: [':W!'],
        public: { $new: ['=f', { re: ['&', ':S!'], writes: true }] },
        instance: {
          public: { h: ['=f', { re: 'Integer', writes: false }], get: ['=f', { re: 'Integer', writes: false }] },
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
          public: { $new: ['=f', { re: ['&', ':S!'], writes: true }] },
          instance: {
            public: { get: ['=f', { re: 'Integer', writes: false }], h: ['=f', { re: 'Integer', writes: false }] },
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
    `).interface.service).toEqual({ public: { go: ['=f', { re: 'Integer', writes: false }] } });
  });

  it('a type in a doc is the class name without `!`', () => {
    expect(extract(`
      W! = () -> *{
        @get = { return 1 }
      }
      @go = (w W) -> { return 1 }
    `).interface.service).toEqual({ public: { go: ['=f', { args: 'W', re: 'Integer', writes: false }] } });
  });
});

describe('class interface — return paths', () => {
  it('a value and self show both, whichever comes first', () => {
    const expected = { public: { 'go!': ['=f', { args: 'Boolean', re: ['=or', 'Integer', ':*'], writes: true }] } };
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
        public: { $new: ['=f', { re: ['&', ':C'], writes: false }] },
        instance: {
          public: {
            'go!': ['=f',
              {
                args: 'Boolean',
                re: ['=or', 'Integer', ':*'],
                writes: true,
              },
            ],
          },
          protected: { '~n': ['=f', { re: 'Integer', writes: false }] },
          ':~n': {
            public: {
              $get: ['=f', { re: 'Integer', writes: false }],
              $set: ['=f', { args: 'Integer', writes: true }],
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
    expect(doc).toEqual({ public: { 'go!': ['=f', { args: 'Boolean', re: 'Integer', writes: true }] } });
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
        'go!': ['=f', { args: 'Boolean', re: ['=or', 'Integer', ':*'], writes: true }],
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
    expect(doc).toEqual({ public: { 'go!': ['=f', { args: 'Boolean', re: ':*', writes: true }] } });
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
    `).interface.service).toEqual({ public: { 'go!': ['=f', { re: ':*', writes: true }] } });
  });

  it('a read-only function can mix them as well', () => {
    expect(extract(`
      @go = (b Boolean) -> {
        if b { return 1 }
        return self
      }
    `).interface.service).toEqual({
      public: {
        go: ['=f', { args: 'Boolean', re: ['=or', 'Integer', ':*'], writes: false }],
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
    `).interface.service).toEqual({ public: { 'fire.': ['=f', { args: 'Boolean', writes: true }] } });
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
        go: ['=f',
          {
            args: ['=f', { re: ['=or', 'Integer', ':*'], writes: true }],
            re: 'Integer',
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
    expect(doc).toEqual({ public: { f: ['=f', { args: 'Boolean', re: 'Integer', writes: false }] } });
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
    `).interface.service).toEqual({ public: { f: ['=f', { args: 'Boolean', re: 'Integer', writes: false }] } });
  });

  it('an `if` that isn\'t the tail returns nothing', () => {
    expect(extract(`
      @f = (b Boolean) -> {
        if b { 1 } else { 2 }
        return "x"
      }
    `).interface.service).toEqual({ public: { f: ['=f', { args: 'Boolean', re: 'Text', writes: false }] } });
  });
});
