import { extract, compile } from '../../index.js';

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
          do_this: [{ args: ['Text', { b: 'Integer' }], re: [{ output: 'Boolean' }], writes: false }],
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
      service: { public: { fetch: [{ args: [{ key: 'Text' }], re: [{ value: 'Text' }], writes: false }] } },
    });
  });
});

describe('compile', () => {
  it('returns a string', () => {
    const { ast } = extract('');
    const output = compile(ast);
    expect(typeof output).toBe('string');
  });
});

// A program's compiled runtime holds what it uses, through what that uses in turn: a
// program with no List has none of List's functions. notes/bundle-size-stratification-2026-05-09.md.
describe('compile emits only the runtime a program reaches', () => {
  const plain = extract('@hello = { "hi" }').ast;
  const listed = extract('@size = (xs List[Integer]) -> { List.size(xs) }').ast;

  it('on js', () => {
    expect(compile(plain, { target: 'js' })).not.toMatch(/^function _bv_list_size\b/m);
    expect(compile(listed, { target: 'js' })).toMatch(/^function _bv_list_size\b/m);
  });

  it('on rust', () => {
    expect(compile(plain, { target: 'rust' })).not.toMatch(/^fn bv_list_size\b/m);
    expect(compile(listed, { target: 'rust' })).toMatch(/^fn bv_list_size\b/m);
  });
});
