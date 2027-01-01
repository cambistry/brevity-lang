import { extract } from '../../index.js';
import { parseInterface } from '../../src/parser_interface.js';

// In the service document a public singleton is a sub-service: `name { members }`.
describe('a public singleton in the service document', () => {
  it('is a sub-service, with its members, nested ones included', () => {
    expect(extract(`
      @s = actor {
        @n *Integer = 0
        @get = () -> 1
        @inner = actor {
          @ping = () -> 2
        }
      }
      @empty = actor {
      }
    `).interface.service).toEqual({
      ':s': {
        public: { n: ['=f', { re: 'Integer', writes: false }], get: ['=f', { re: 'Integer', writes: false }] },
        ':n': {
          public: {
            $get: ['=f', { re: 'Integer', writes: false }],
            $set: ['=f', { args: 'Integer', writes: true }],
          },
        },
        ':inner': { public: { ping: ['=f', { re: 'Integer', writes: false }] } },
      },
      ':empty': {},
    });
  });

  it('is a sub-service inside a class', () => {
    expect(extract(`
      @Box = (seed Integer) -> *{
        @tally = actor {
          @get = () -> 1
        }
        @read = () -> 2
      }
    `).interface.service).toEqual({
      ':Box': {
        public: { $new: ['=f', { args: 'Integer', re: ['&', ':Box'], writes: false }] },
        instance: {
          public: { read: ['=f', { re: 'Integer', writes: false }] },
          ':tally': { public: { get: ['=f', { re: 'Integer', writes: false }] } },
        },
      },
    });
  });

  it('a private singleton is not in it', () => {
    expect(extract(`
      s = actor {
        @get = () -> 1
      }
      @go = () -> 2
    `).interface.service).toEqual({ public: { go: ['=f', { re: 'Integer', writes: false }] } });
  });

  it('reads back as a document of its own', () => {
    const doc = parseInterface('{\n  s {\n    get () -> (Integer)\n    inner {\n      ping () -> (Integer)\n    }\n  }\n  Box (Integer) -> *{\n    tally {\n      get () -> (Integer)\n    }\n  }\n}');
    expect(doc.__services.s.get).toEqual([{ params: [], returns: [{ name: null, type: 'Integer', positional: true }], effect: 'read' }]);
    expect(doc.__services.s.__services.inner.ping).toEqual([{ params: [], returns: [{ name: null, type: 'Integer', positional: true }], effect: 'read' }]);
    expect(doc.__types.Box.services.tally.get).toEqual([{ params: [], returns: [{ name: null, type: 'Integer', positional: true }], effect: 'read' }]);
  });
});
