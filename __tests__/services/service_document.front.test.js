import { extract } from '../../index.js';

// The Wire service document a file publishes: notes/wire-type-encoding-2026-11-21.md
// ("The document"). A tree of addresses; each node has its `public` and `protected`
// ops and its `types`, nested addresses under colon-prefixed keys. Every op's value
// is a list of signatures.

describe('the service document', () => {
  it('lists every op at every address', () => {
    const { interface: iface } = extract(`
      use Widget = "./widget" as { total () ~> (Integer) }
      term Point(Integer, y: Integer)
      @val = 100
      @origin = Point(0, y: 0)
      @cell *Text = "hi"
      untracked @log *Text = ""
      count *Integer = 0
      @bump! = { count <- count + 1; return count }
      @fetch = { n Integer = Widget.total(); return n }
      untracked @note. = (m Text) -> { @log <- @log + m }
      @size = (t Text) -> 1
      @size = (n Integer) -> 2
      @G = () -> *{
        step = () -> 1
      }
      @T = @G ^ (name Text) -> *{
        @get = () -> step()
      } ^ {
        @made = () -> 1
      }
    `);
    expect(iface.service).toEqual({
      public: {
        val: ['=f', { re: 'Integer', writes: false }],
        origin: ['=f', { re: ':Point', writes: false }],
        cell: ['=f', { re: 'Text', writes: false }],
        log: ['=f', { re: 'Text', writes: false }],
        'bump!': ['=f', { re: 'Anything', writes: true }],
        fetch: ['=f', { re: 'Integer' }],
        'note.': ['=f', { args: 'Text', writes: 'untracked' }],
        size: ['=f',
          { args: 'Text', re: 'Integer', writes: false },
          { args: 'Integer', re: 'Integer', writes: false },
        ],
      },
      types: {
        ':Point': ['=', 'Integer', { y: 'Integer' }],
      },
      ':cell': {
        public: {
          $get: ['=f', { re: 'Text', writes: false }],
          $set: ['=f', { args: 'Text', writes: true }],
        },
      },
      ':log': {
        public: {
          $get: ['=f', { re: 'Text', writes: false }],
          $set: ['=f', { args: 'Text', writes: 'untracked' }],
        },
      },
      ':G': {
        public: {
          $new: ['=f', { re: ['&', ':G'], writes: false }],
        },
        instance: {
          protected: {
            '~step': ['=f', { re: 'Integer', writes: false }],
          },
        },
      },
      ':T': {
        extends: [':G'],
        public: {
          $new: ['=f', { args: 'Text', re: ['&', ':T'], writes: false }],
          made: ['=f', { re: 'Integer', writes: false }],
        },
        instance: {
          public: {
            get: ['=f', { re: 'Anything', writes: false }],
          },
          protected: {
            '~step': ['=f', { re: 'Integer', writes: false }],
          },
        },
      },
    });
  });

  it('a subclass with no constructor of its own takes its parent\'s params', () => {
    const { interface: iface } = extract(`
      @G = (n Integer) -> *{
      }
      @U = @G ^ *{
        @more = () -> 2
      }
    `);
    expect(iface.service).toEqual({
      ':G': {
        public: {
          $new: ['=f', { args: 'Integer', re: ['&', ':G'], writes: false }],
        },
        instance: {},
      },
      ':U': {
        extends: [':G'],
        public: {
          $new: ['=f', { args: 'Integer', re: ['&', ':U'], writes: false }],
        },
        instance: {
          public: {
            more: ['=f', { re: 'Integer', writes: false }],
          },
        },
      },
    });
  });

  it('a type declared in a class is the class\'s, named bare inside it', () => {
    const { interface: iface } = extract(`
      @W = () -> *{
        term X(Integer)
        @x = (p X) -> p
      }
    `);
    expect(iface.service).toEqual({
      ':W': {
        public: {
          $new: ['=f', { re: ['&', ':W'], writes: false }],
        },
        types: {
          ':X': 'Integer',
        },
        instance: {
          public: {
            x: ['=f', { args: ':W:X', re: ':W:X', writes: false }],
          },
        },
      },
    });
  });

  it('a type reached through another service is its address there', () => {
    const { interface: iface } = extract(`
      use Geo = "./geo"
      @p = (q Geo::Point) -> q
    `);
    expect(iface.service).toEqual({
      public: {
        p: ['=f', { args: './geo:Point', re: './geo:Point', writes: false }],
      },
    });
  });

  it('a public singleton is a node of its own', () => {
    const { interface: iface } = extract(`
      @s = actor {
        @k = () -> 1
      }
    `);
    expect(iface.service).toEqual({
      ':s': {
        public: {
          k: ['=f', { re: 'Integer', writes: false }],
        },
      },
    });
  });

  it('a constructor profile in a published signature is a compile error', () => {
    expect(() => extract('@build = (make: (start: Integer) -> *{ get () -> (Integer) }) -> 1\n'))
      .toThrow("A constructor profile can't be a type here: '(start: Integer) -> *{ get () -> (Integer) }'");
  });
});
