import { extract } from '../../index.js';

describe('constructor delimited form — optional args — runtime', () => {
  it('a negative default renders as optional', () => {
    expect(extract(`
      @Offset = (a Integer, b: Integer = -1) -> *{}
      @Below = (b Integer = -2) -> *{}
    `).interface.service).toEqual({
      ':Offset': {
        public: {
          $new: ['=f', { args: ['=', 'Integer', { b: ['=opt', 'Integer'] }], re: ['&', ':Offset'], writes: false }],
        },
        instance: {},
      },
      ':Below': {
        public: { $new: ['=f', { args: ['=opt', 'Integer'], re: ['&', ':Below'], writes: false }] },
        instance: {},
      },
    });
  });
});

// An expression default runs in the constructor once the other params are
// bound (notes/param-default-expressions-2026-11-10.md).
describe('constructor delimited form — expression defaults', () => {
  it('renders as optional', () => {
    expect(extract(`
      @A = () -> *{}
      @Sum = (a Integer, b Integer = 1 + 2) -> *{}
      @Sub = @A ^ (n Integer = 1 + 2) -> *{ super() }
    `).interface.service).toEqual({
      ':A': { public: { $new: ['=f', { re: ['&', ':A'], writes: false }] }, instance: {} },
      ':Sum': {
        public: { $new: ['=f', { args: ['=', 'Integer', ['=opt', 'Integer']], re: ['&', ':Sum'], writes: false }] },
        instance: {},
      },
      ':Sub': {
        extends: [':A'],
        public: { $new: ['=f', { args: ['=opt', 'Integer'], re: ['&', ':Sub'], writes: false }] },
        instance: {},
      },
    });
  });
});
