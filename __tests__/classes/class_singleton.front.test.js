import { extract } from '../../index.js';
import { parseInterface } from '../../src/parser_interface.js';

describe('class members — lineal scope', () => {
  it('its closer ends the class: members after it are the file\'s', () => {
    const { ast } = extract(`
      C = actor -->
        count *Integer = 0

        new = *(
            seed Integer
        ) -->
          n Integer = count + seed
        end new
      end C

      @after = () -> 1
    `);
    expect(ast.actors.find(a => !a.name).functions.map(f => f.name)).toContain('@after');
    expect(ast.actors.find(a => a.name === 'C').functions.map(f => f.name)).not.toContain('@after');
  });
});

describe('class members — lineal singleton forms', () => {
  it('a parent, then a lineal singleton layer: `B = A ^ -->`', () => {
    const { ast } = extract(`
      A = (n Integer) -> *{
        @get = () -> n
      }
      B = A ^ -->
        @count *Integer = 3

        @bump! = { @count <- @count + 1 }
      end B
      @go = () -> 1
    `);
    expect(ast.actors.find(a => a.name === 'B').supertypes.map(t => t.supertype)).toEqual(['A']);
    expect(ast.actors.find(a => a.name === 'B_singleton').functions.map(f => f.name)).toEqual(expect.arrayContaining(['@count', '@bump!']));
  });
});

describe('class members in the service document', () => {
  it('follow the constructor', () => {
    expect(extract(`
      @C = actor {
        @count *Integer = 0
        new = (seed Integer) -> *{
          @n = () -> 1
        }
      }
    `).interface.service).toEqual({
      ':C': {
        public: {
          $new: ['=f', { args: 'Integer', re: ['&', ':C'], writes: false }],
          count: ['=f', { re: 'Integer', writes: false }],
        },
        ':count': {
          public: {
            $get: ['=f', { re: 'Integer', writes: false }],
            $set: ['=f', { args: 'Integer', writes: true }],
          },
        },
        instance: { public: { n: ['=f', { re: 'Integer', writes: false }] } },
      },
    });
  });

  it('read back as a document of their own', () => {
    const doc = parseInterface('{\n  C (Integer) -> *{\n    n () -> (Integer)\n  } ^ {\n    count *Integer\n  }\n}');
    expect(doc.__types.C.functions).toEqual([{ name: 'n', effect: 'read', params: [], returns: [{ name: null, type: 'Integer', positional: true }] }]);
    expect(doc.__types.C.members.__fields.count).toEqual({ type: 'Integer', cell: true, readOnly: false });
  });
});
