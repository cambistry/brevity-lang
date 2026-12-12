import { compileSource, expectBehavior } from '../helpers.js';

// A tuple's fields are named in the source: read by a destructure, changed by building a new
// tuple. State with keys computed at runtime is a declared type's, or a List of a declared pair
// (notes/tuple-is-a-form-2026-12-07.md; a List's elements are values, never tuples:
// notes/opre-op-args-bracketed-re-collapsed-2026-12-11.md).
describe('a tuple\'s fields by name, and keyed state', () => {
  const script = `
    term Entry(key: Text)
    term Pair(Text, Text)
    g = () -> (7, n: 2)
    entry *Entry = Entry(key: "val")
    pairs *List[Pair] = [Pair("key", "val")]

    @field = {
      o = (1, a: "x")
      :a = o
      return a
    }
    @replied = {
      :n = g()
      return n
    }
    @set! = (v Text) -> { entry <- Entry(key: v) }
    @read = { return entry.key }
    @add! = (k Text, v Text) -> { pairs <- pairs.append(Pair(k, v)) }
    @list = { return pairs }
  `;

  it('a field by its name, of a local and of a reply', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'field', from: 'c' } },
      { output: { id: '1', re: 'x', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: 'replied', from: 'c' } },
      { output: { id: '2', re: 2, ty: 'Integer', to: 'c' } },
    );
  });

  it('a cell of a declared type is replaced whole', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['z'], 'set!'], ty: 'Text', from: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', op: 'read', from: 'c' } },
      { output: { id: '2', re: 'z', ty: 'Text', to: 'c' } },
    );
  });

  it('computed keys: a List of pairs', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['b', 'x'], 'add!'], ty: ['Text', 'Text'], from: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', op: 'list', from: 'c' } },
      { output: { id: '2', re: [['key', 'val'], ['b', 'x']], ty: ['%t', 'List', [':Pair', ':Pair']], to: 'c' } },
    );
  });
});

describe('a tuple has no computed key and no address — compile errors', () => {
  it('Tuple names nothing: no put or get', () => {
    expect(() => compileSource(`
      @f = (k Text) -> {
        o = (a: 1)
        p = Tuple.put(o, k, 2)
        return ...p
      }
    `)).toThrow("'Tuple' is not defined");
  });

  it('a cell of a shape', () => {
    expect(() => compileSource(`
      obj *(key: Text) = (key: "val")
      @f = { obj }
    `)).toThrow('a tuple has no address');
  });
});
