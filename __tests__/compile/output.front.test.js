import { extract } from '../../index.js';

describe('extract', () => {
  let result;

  beforeEach(() => {
    result = extract('');
  });

  it('returns an ast key', () => {
    expect(result).toHaveProperty('ast');
  });

  it('returns an interface key', () => {
    expect(result).toHaveProperty('interface');
  });

  it('throws when input is not a string', () => {
    expect(() => extract(123)).toThrow(TypeError);
  });

  it('returns an interface document with function signatures', () => {
    const source = `
      @do_this = (
        a Text
        b: Integer
      ) -->
        return (output: value as Boolean)
      end @do_this
    `;

    const { interface: iface } = extract(source);

    expect(iface).toEqual({
      structures: [],
      params: '()',
      service: {
        public: {
          do_this: ['=f', { args: ['=', 'Text', { b: 'Integer' }], re: { output: 'Boolean' }, writes: false }],
        },
      },
    });
  });

  it('non-empty params render alongside service', () => {
    const source = `
      use DB = "/db" as { lookup (key: Text) -> (value: Text) }
      use limit Integer = limit

      @fetch = (key: Text) -> value: "ok"
    `;

    const { interface: iface } = extract(source);

    expect(iface).toEqual({
      structures: [],
      params: '(\n  "/db": {\n    lookup (key: Text) -> (value: Text)\n  }\n  "limit": Integer\n)',
      service: { public: { fetch: ['=f', { args: { key: 'Text' }, re: { value: 'Text' }, writes: false }] } },
    });
  });
});
