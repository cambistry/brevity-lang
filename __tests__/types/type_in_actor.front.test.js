import { extract } from '../../index.js';

describe('a type declared in a class', () => {
  it('goes in the class\'s entry in the service document', () => {
    const { interface: iface } = extract(`
      term P(Integer)
      @W = () -> *{
        term X(Integer)
        @get = () -> X(1)
      }
      @S = actor {
        term Widget(Text, Text)
      }
      Q = () -> *{
        term Hidden(Integer)
      }
    `);
    expect(iface.service).toEqual({
      types: { ':P': 'Integer' },
      ':S': { types: { ':Widget': ['=', 'Text', 'Text'] } },
      ':W': {
        public: { $new: ['=f', { re: ['&', ':W'], writes: false }] },
        types: { ':X': 'Integer' },
        instance: { public: { get: ['=f', { re: ':W:X', writes: false }] } },
      },
    });
  });
});
