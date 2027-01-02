import { expectBehavior, compileSource } from '../helpers.js';

// A cell's function is called as its type's, the cell its first arg (notes/type-namespaces-settled-2026-11-27.md):
// one taking nothing more bare or with empty parens (`t.upper`, `t.upper()`,
// notes/zero-arity-calls-2026-11-06.md), its other args in parens, a List's sort by a function given it.
describe('a call on a cell of a built-in type', () => {
  const script = String.raw`
    t *Text = "ab"
    xs *List[Integer] = [1, 3, 2]
    m *Map[Text, Integer] = { "a" => 1 }
    @upper = () -> t.upper()
    @counts = () : Integer -> xs.size() * 10 + m.size()
    @reversed! = {
      xs.reverse!()
      return xs
    }
    @by = () -> xs.sort((a Integer, b Integer) -> a > b)
    @byKey = () -> xs.sort((a Integer) -> 0 - a)
    @sorted! = {
      xs.sort!((a Integer, b Integer) -> a < b)
      return xs
    }
  `;

  it('with empty parens, as bare; a sort by the function given it, its ! the cell\'s write', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'upper', fr: 'c' } },
      { output: { id: '1', re: 'AB', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: 'counts', fr: 'c' } },
      { output: { id: '2', re: 31, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'reversed!', fr: 'c' } },
      { output: { id: '3', re: [2, 3, 1], ty: ['%t', 'List', ['Integer', 'Integer', 'Integer']], to: 'c' } },
      { input: { id: '4', op: 'by', fr: 'c' } },
      { output: { id: '4', re: [3, 2, 1], ty: ['%t', 'List', ['Integer', 'Integer', 'Integer']], to: 'c' } },
      { input: { id: '5', op: 'byKey', fr: 'c' } },
      { output: { id: '5', re: [3, 2, 1], ty: ['%t', 'List', ['Integer', 'Integer', 'Integer']], to: 'c' } },
      { input: { id: '6', op: 'sorted!', fr: 'c' } },
      { output: { id: '6', re: [1, 2, 3], ty: ['%t', 'List', ['Integer', 'Integer', 'Integer']], to: 'c' } },
    );
  });
});

describe('a call on a cell: its args are counted as its function\'s', () => {
  it('a function taking nothing more given an arg', () => {
    expect(() => compileSource('t *Text = "a"\n@go = { return t.upper(1) }\n')).toThrow("'t.upper' takes 0 arguments, got 1 (line 2)");
  });

  it('one taking an arg given none', () => {
    expect(() => compileSource('t *Text = "abc"\n@go = { return t.take() }\n')).toThrow("'t.take' takes 1 argument, got 0 (line 2)");
  });
});
