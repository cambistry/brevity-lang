import { extract, compile } from '../../index.js';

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
