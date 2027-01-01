import { extract } from '../../index.js';
import { documentShape } from '../../src/service_doc.js';

// Every actor is extensible for now, so a class's doc lists what an extender may use
// and override beside its public members: protected functions (`~h (…) -> (…)`) and
// protected cells (`~count *Integer`; `&` for one that isn't `*`), in its class block's
// `^ { … }` and in its instances' `*{ … }`, composite. A child block's override table
// is computed from its parent's doc, and is what its `$extend` carries.
// See notes/wire-extend-and-as-2026-11-20.md ("The extension doc", "$extend").

describe('the extension section', () => {
  it("lists a block's protected functions and cells, never its private ones", () => {
    expect(extract(`
      @A = (n Integer) -> *{
        @n = () -> n
      } ^ {
        count *Integer = 10
        limit Integer = 3
        @total *Integer = 0
        h = (x Integer) -> x
        @f = () -> 1
        #p = () -> 2
      }
      @go = () -> 1
    `).interface.service).toEqual({
      public: { go: ['=f', { re: 'Integer', writes: false }] },
      ':A': {
        public: {
          $new: ['=f', { args: 'Integer', re: ['&', ':A'], writes: false }],
          total: ['=f', { re: 'Integer', writes: false }],
          f: ['=f', { re: 'Integer', writes: false }],
        },
        protected: {
          '~count': ['=f', { re: 'Integer', writes: false }],
          '~limit': ['=f', { re: 'Integer', writes: false }],
          '~h': ['=f', { args: 'Integer', re: 'Integer', writes: false }],
        },
        ':total': {
          public: {
            $get: ['=f', { re: 'Integer', writes: false }],
            $set: ['=f', { args: 'Integer', writes: true }],
          },
        },
        ':~count': {
          public: {
            $get: ['=f', { re: 'Integer', writes: false }],
            $set: ['=f', { args: 'Integer', writes: true }],
          },
        },
        ':~limit': { public: { $get: ['=f', { re: 'Integer', writes: false }] } },
        instance: { public: { n: ['=f', { re: 'Anything', writes: false }] } },
      },
    });
  });

  it('a block that extends another presents the composite', () => {
    expect(extract(`
      @A = () -> *{} ^ {
        count *Integer = 10
        limit Integer = 3
        @total *Integer = 0
        h = (x Integer) -> x
        @f = () -> 1
      }
      @B = @A ^ {
        count *Integer = 20
        k = () -> 5
      }
      @go = () -> 1
    `).interface.service[':B']).toEqual({
      extends: [':A'],
      public: {
        $new: ['=f', { re: ['&', ':B'], writes: false }],
        total: ['=f', { re: 'Integer', writes: false }],
        f: ['=f', { re: 'Integer', writes: false }],
      },
      protected: {
        '~count': ['=f', { re: 'Integer', writes: false }],
        '~limit': ['=f', { re: 'Integer', writes: false }],
        '~k': ['=f', { re: 'Integer', writes: false }],
        '~h': ['=f', { args: 'Integer', re: 'Integer', writes: false }],
      },
      ':total': {
        public: { $get: ['=f', { re: 'Integer', writes: false }], $set: ['=f', { args: 'Integer', writes: true }] },
      },
      ':~count': {
        public: { $get: ['=f', { re: 'Integer', writes: false }], $set: ['=f', { args: 'Integer', writes: true }] },
      },
      ':~limit': { public: { $get: ['=f', { re: 'Integer', writes: false }] } },
      instance: {},
    });
  });

  it("lists a class's instances' protected functions and cells, never private ones", () => {
    expect(extract(`
      @T = (@n: Integer) -> *{
        count *Integer = 0
        step = () -> 1
        @f = () -> 2
        #p = () -> 3
      }
      @go = () -> 1
    `).interface.service[':T']).toEqual({
      public: { $new: ['=f', { args: { n: 'Integer' }, re: ['&', ':T'], writes: false }] },
      instance: {
        public: { n: ['=f', { re: 'Integer', writes: false }], f: ['=f', { re: 'Integer', writes: false }] },
        protected: {
          '~count': ['=f', { re: 'Integer', writes: false }],
          '~step': ['=f', { re: 'Integer', writes: false }],
        },
        ':~count': {
          public: {
            $get: ['=f', { re: 'Integer', writes: false }],
            $set: ['=f', { args: 'Integer', writes: true }],
          },
        },
      },
    });
  });

  it('a class that extends another presents the composite', () => {
    expect(extract(`
      @T = (@n: Integer) -> *{
        count *Integer = 0
        step = () -> 1
      }
      @U = @T ^ (k Integer) -> *{
        super(n: k)
        j = () -> 5
      }
      @go = () -> 1
    `).interface.service[':U']).toEqual({
      extends: [':T'],
      public: { $new: ['=f', { args: 'Integer', re: ['&', ':U'], writes: false }] },
      instance: {
        public: { n: ['=f', { re: 'Integer', writes: false }] },
        protected: {
          '~count': ['=f', { re: 'Integer', writes: false }],
          '~step': ['=f', { re: 'Integer', writes: false }],
          '~j': ['=f', { re: 'Integer', writes: false }],
        },
        ':~count': {
          public: {
            $get: ['=f', { re: 'Integer', writes: false }],
            $set: ['=f', { args: 'Integer', writes: true }],
          },
        },
      },
    });
  });

  it('reads back: protected entries apart from what a caller sees', () => {
    const cell = { public: { $get: ['=f', { re: 'Integer', writes: false }], $set: ['=f', { args: 'Integer', writes: true }] } };
    const doc = documentShape({
      ':A': {
        public: {
          $new: ['=f', { args: { n: 'Integer' }, re: ['&', ':A'], writes: false }],
          g: ['=f', { re: 'Integer', writes: false }],
        },
        protected: {
          '~count': ['=f', { re: 'Integer', writes: false }],
          '~h': ['=f', { args: 'Integer', re: 'Integer', writes: false }],
        },
        ':~count': cell,
        instance: {
          public: { n: ['=f', { re: 'Integer', writes: false }], f: ['=f', { re: 'Integer', writes: false }] },
          protected: { '~step': ['=f', { re: 'Integer', writes: false }] },
        },
      },
    });
    expect(doc.__types.A.functions.map(f => f.name)).toEqual(['n', 'f']);
    expect(doc.__types.A.instanceProtected).toEqual({
      '~step': [{ params: [], returns: [{ name: null, typeEnc: 'Integer', positional: true }], effect: 'read' }],
    });
    expect(Object.keys(doc.__types.A.members).filter(k => !k.startsWith('__'))).toEqual(['g']);
    expect(doc.__types.A.members.__protected).toEqual({
      '~count': [{ params: [], returns: [{ name: null, typeEnc: 'Integer', positional: true }] }],
      '~h': [{ params: [{ name: null, typeEnc: 'Integer', positional: true }], returns: [{ name: null, typeEnc: 'Integer', positional: true }], effect: 'read' }],
      __fields: { '~count': { typeEnc: 'Integer', cell: true, readOnly: false } },
    });
  });
});
