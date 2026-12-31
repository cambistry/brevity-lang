import { expectBehavior } from '../helpers.js';

// A Map (notes/map-and-collection-literals-2026-12-26.md): keyed by Text or Integer, its
// functions, `==` by content, iterated sorted by key. On the wire, its entries sorted by key, as
// `[k, v]` pairs, `ty` each entry's; one entry is its pair alone, as a List of one is its element:
// `re: [["a", 1], ["b", 2]], ty: ["%t", "Map", [["Text", "Integer"], ["Text", "Integer"]]]`;
// `re: ["a", 1], ty: ["%t", "Map", ["Text", "Integer"]]`.
describe('Map functions', () => {
  const script = String.raw`
    c *Map[Text, Integer] = { "b" => 2, "a" => 1 }
    named Map[Text, Integer] = { "x" => 7 }
    bare = { "y" => 8 }
    @all = () -> c
    @size = () -> c.size
    @keys = () -> Map.keys(c)
    @values = () -> Map.values(c)
    @has = (k Text) -> Map.has?(c, k)
    @empty = () -> Map.empty?(c)
    @get = (k Text) -> c[k]
    @fromFile = (k Text) -> { return named[k], bare[k] }
    @put! = (k Text, v Integer) -> { c.put!(k, v) }
    @remove! = (k Text) -> { c.remove!(k) }
    @with = (k Text, v Integer) -> Map.put(c, k, v)
    @without = (k Text) -> Map.remove(c, k)
    @same = (m Map[Text, Integer]) -> m == c
    @ints = () -> { 10 => "ten", 2 => "two" }
    @none = () : Map[Text, Integer] -> {}
    @made = () : Map[Text, Integer] -> Map()
  `;

  it('a Map replied: its entries sorted by key', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'all', fr: 'c' } },
      { output: { id: '1', re: [['a', 1], ['b', 2]], ty: ['%t', 'Map', [['Text', 'Integer'], ['Text', 'Integer']]], to: 'c' } },
      { input: { id: '2', op: 'ints', fr: 'c' } },
      { output: { id: '2', re: [[2, 'two'], [10, 'ten']], ty: ['%t', 'Map', [['Integer', 'Text'], ['Integer', 'Text']]], to: 'c' } },
      { input: { id: '3', op: 'none', fr: 'c' } },
      { output: { id: '3', re: [], ty: ['%t', 'Map'], to: 'c' } },
      { input: { id: '4', op: 'made', fr: 'c' } },
      { output: { id: '4', re: [], ty: ['%t', 'Map'], to: 'c' } },
    );
  });

  it('size, keys and values, sorted by key; has? and empty?', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'size', fr: 'c' } },
      { output: { id: '1', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'keys', fr: 'c' } },
      { output: { id: '2', re: ['a', 'b'], ty: ['%t', 'List', ['Text', 'Text']], to: 'c' } },
      { input: { id: '3', op: 'values', fr: 'c' } },
      { output: { id: '3', re: [1, 2], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
      { input: { id: '4', op: { has: 'a' }, ty: 'Text', fr: 'c' } },
      { output: { id: '4', re: true, ty: 'Boolean', to: 'c' } },
      { input: { id: '5', op: { has: 'z' }, ty: 'Text', fr: 'c' } },
      { output: { id: '5', re: false, ty: 'Boolean', to: 'c' } },
      { input: { id: '6', op: 'empty', fr: 'c' } },
      { output: { id: '6', re: false, ty: 'Boolean', to: 'c' } },
    );
  });

  it("m[k]: the key's value, or null; the file's Map, typed or not, read in a function", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { get: 'b' }, ty: 'Text', fr: 'c' } },
      { output: { id: '1', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { get: 'z' }, ty: 'Text', fr: 'c' } },
      { output: { id: '2', re: null, ty: 'null', to: 'c' } },
      { input: { id: '3', op: { fromFile: 'x' }, ty: 'Text', fr: 'c' } },
      { output: { id: '3', re: [7, null], ty: ['Integer', 'null'], to: 'c' } },
      { input: { id: '4', op: { fromFile: 'y' }, ty: 'Text', fr: 'c' } },
      { output: { id: '4', re: [null, 8], ty: ['null', 'Integer'], to: 'c' } },
    );
  });

  it('put and remove give a new Map, the cell as it was', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { with: ['c', 3] }, ty: ['Text', 'Integer'], fr: 'c' } },
      { output: { id: '1', re: [['a', 1], ['b', 2], ['c', 3]], ty: ['%t', 'Map', [['Text', 'Integer'], ['Text', 'Integer'], ['Text', 'Integer']]], to: 'c' } },
      { input: { id: '2', op: { without: 'a' }, ty: 'Text', fr: 'c' } },
      { output: { id: '2', re: ['b', 2], ty: ['%t', 'Map', ['Text', 'Integer']], to: 'c' } },
      { input: { id: '3', op: 'size', fr: 'c' } },
      { output: { id: '3', re: 2, ty: 'Integer', to: 'c' } },
    );
  });

  it('put! and remove! write the cell', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'put!': ['a', 5] }, ty: ['Text', 'Integer'], fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', op: 'all', fr: 'c' } },
      { output: { id: '2', re: [['a', 5], ['b', 2]], ty: ['%t', 'Map', [['Text', 'Integer'], ['Text', 'Integer']]], to: 'c' } },
      { input: { id: '3', op: { 'remove!': 'b' }, ty: 'Text', fr: 'c' } },
      { output: { id: '3', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '4', op: 'all', fr: 'c' } },
      { output: { id: '4', re: ['a', 5], ty: ['%t', 'Map', ['Text', 'Integer']], to: 'c' } },
    );
  });

  it('a Map sent, read by its ty; == by content', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { same: [['b', 2], ['a', 1]] }, ty: ['%t', 'Map', [['Text', 'Integer'], ['Text', 'Integer']]], fr: 'c' } },
      { output: { id: '1', re: true, ty: 'Boolean', to: 'c' } },
      { input: { id: '2', op: { same: ['a', 1] }, ty: ['%t', 'Map', ['Text', 'Integer']], fr: 'c' } },
      { output: { id: '2', re: false, ty: 'Boolean', to: 'c' } },
      { input: { id: '3', op: { same: [['a', 1], ['b', 2]] }, ty: ['%t', 'Map', ['Text', 'Integer']], fr: 'c' } },
      { output: { id: '3', re: true, ty: 'Boolean', to: 'c' } },
    );
  });
});

// A value of a union, and a bare `*Map`'s any key: each entry tagged by what it holds; Text
// sorted by its characters, Integers before Text.
describe('Map entries of several types', () => {
  const script = String.raw`
    any *Map = {}
    @mixed = () : Map[Text, Integer | Text] -> { "n" => 1, "t" => "x" }
    @add! = (k Text, v Integer) -> { any.put!(k, v) }
    @addAt! = (k Integer, v Text) -> { any.put!(k, v) }
    @all = () -> any
    @text = (m Map[Text, Text]) -> Map.keys(m)
    term Bag(tags: Map[Text, Text], name: Text)
    @bag = () -> Bag(tags: { "y" => "2", "#<x" => "1" }, name: "b")
    @one = () -> Bag(tags: { "x" => "1" }, name: "b")
    @tagsOf = (b Bag) -> Map.keys(b.tags)
    @back = (b Bag) -> b
  `;

  it('a union value: each entry its own tag', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'mixed', fr: 'c' } },
      { output: { id: '1', re: [['n', 1], ['t', 'x']], ty: ['%t', 'Map', [['Text', 'Integer'], ['Text', 'Text']]], to: 'c' } },
    );
  });

  it('a bare *Map: any key, Integers sorted before Text', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'add!': ['b', 1] }, ty: ['Text', 'Integer'], fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', op: { 'addAt!': [3, 'x'] }, ty: ['Integer', 'Text'], fr: 'c' } },
      { output: { id: '2', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '3', op: 'all', fr: 'c' } },
      { output: { id: '3', re: [[3, 'x'], ['b', 1]], ty: ['%t', 'Map', [['Integer', 'Text'], ['Text', 'Integer']]], to: 'c' } },
    );
  });

  it("Text keys sorted by their characters, escaped on the wire", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { text: [['é', 'x'], ['z', 'y'], ['\\#<a', 'w']] }, ty: ['%t', 'Map', ['Text', 'Text']], fr: 'c' } },
      { output: { id: '1', re: ['\\#<a', 'z', 'é'], ty: ['%t', 'List', ['Text', 'Text', 'Text']], to: 'c' } },
    );
  });

  it("a term's Map field: its pairs whole, as its field's type writes it, read back as a Map", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bag', fr: 'c' } },
      { output: { id: '1', re: { name: 'b', tags: [['\\#<x', '1'], ['y', '2']] }, ty: ':Bag', to: 'c' } },
      { input: { id: '2', op: 'one', fr: 'c' } },
      { output: { id: '2', re: { name: 'b', tags: [['x', '1']] }, ty: ':Bag', to: 'c' } },
      { input: { id: '3', op: { tagsOf: { tags: [['q', '2'], ['p', '1']], name: 'n' } }, ty: ':Bag', fr: 'c' } },
      { output: { id: '3', re: ['p', 'q'], ty: ['%t', 'List', ['Text', 'Text']], to: 'c' } },
      { input: { id: '4', op: { back: { tags: [['p', '1']], name: 'n' } }, ty: ':Bag', fr: 'c' } },
      { output: { id: '4', re: { name: 'n', tags: [['p', '1']] }, ty: ':Bag', to: 'c' } },
    );
  });
});
