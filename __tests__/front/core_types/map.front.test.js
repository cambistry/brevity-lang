import { compileTree, functionIn, printContract } from '../helpers.js';

// A Map (notes/map-and-collection-literals-2026-12-26.md): `{ k => v, … }`, `{}` and `Map()`, of
// the type `Map[K, V]`, its key Text or Integer. A literal is typed as a List literal is: its keys'
// types joined and its values'; an empty one, and one composed, by a type written where it rests.

describe('a Map literal and its functions, typed', () => {
  const tree = compileTree(String.raw`
    c *Map = {}
    @go = (m Map[Text, Integer], k Text) -->
      lit = { "a" => 1, "b" => 2 }
      ints = { 1 => "a" }
      nulls = { "a" => 1, "b" => null }
      written Map[Text, Integer | Text] = { "a" => 1, "b" => "x" }
      empty Map[Text, Text] = {}
      made Map[Integer, Boolean] = Map()
      keyed = { k => 1 }
      got = m[k]
      at = m["a"]
      n = Map.size(m)
      has = Map.has?(m, k)
      none = Map.empty?(m)
      keys = Map.keys(m)
      values = Map.values(m)
      put = Map.put(m, "z", 9)
      removed = Map.remove(m, "a")
      composed Map[Text, Integer | Text] = Map.put(m, "z", "nine")
      same = lit == m
      return v: n
    end @go
    @cell = () -->
      any = c
      return v: Map.size(any)
    end @cell
  `);
  const bind = (fn, name) => functionIn(tree, fn).body.find(st => st.name === name);

  it('a literal: its keys and its values, each joined', () => {
    expect(printContract(bind('@go', 'lit'))).toBe('lit Map[Text, Integer]');
    expect(printContract(bind('@go', 'ints'))).toBe('ints Map[Integer, Text]');
    expect(printContract(bind('@go', 'nulls'))).toBe('nulls Map[Text, Integer | null]');
    expect(printContract(bind('@go', 'keyed'))).toBe('keyed Map[Text, Integer]');
  });

  it('a type written: mixed values, an empty literal and Map()', () => {
    expect(printContract(bind('@go', 'written'))).toBe('written Map[Text, Integer | Text] declared');
    expect(printContract(bind('@go', 'empty'))).toBe('empty Map[Text, Text] declared');
    expect(printContract(bind('@go', 'made'))).toBe('made Map[Integer, Boolean] declared');
  });

  it("m[k] is the key's value, or null", () => {
    expect(printContract(bind('@go', 'got'))).toBe('got Integer | null');
    expect(printContract(bind('@go', 'at'))).toBe('at Integer | null');
  });

  it("each function's type", () => {
    expect(['n', 'has', 'none', 'keys', 'values', 'put', 'removed', 'same'].map(n => printContract(bind('@go', n)))).toEqual([
      'n Integer', 'has Boolean', 'none Boolean', 'keys List[Text]', 'values List[Integer]',
      'put Map[Text, Integer]', 'removed Map[Text, Integer]', 'same Boolean',
    ]);
  });

  it('a put composes in transit, and a declared slot takes it', () => {
    expect(printContract(bind('@go', 'composed'))).toBe('composed Map[Text, Integer | Text] declared');
  });

  it('a bare *Map holds any key and value', () => {
    expect(printContract(bind('@cell', 'any'))).toBe('any Map[Anything, Anything | null]');
  });
});

// The file's Map read in a function, as its own value is: typed by its declaration or its literal.
describe("the file's Map, read in a function", () => {
  const tree = compileTree(String.raw`
    named Map[Text, Integer] = { "a" => 1 }
    bare = { "a" => "x" }
    @go = (k Text) -> {
      n = named[k]
      b = bare[k]
      return n, b
    }
  `);
  const bind = (fn, name) => functionIn(tree, fn).body.find(st => st.name === name);

  it("m[k] is the key's value, or null", () => {
    expect(printContract(bind('@go', 'n'))).toBe('n Integer | null');
    expect(printContract(bind('@go', 'b'))).toBe('b Text | null');
  });
});

describe('a Map reply, typed by its literal or its declaration', () => {
  const tree = compileTree(String.raw`
    @lit = () -> { "x" => 1 }
    @empty = () : Map[Text, Text] -> {}
    @as = () -> {} as Map[Text, Text]
    @product = (a Integer, b Integer) -> { a * b => "ab" }
  `);

  it('its type', () => {
    expect(printContract(functionIn(tree, '@lit'))).toBe('@lit replies ["Map[Text, Integer]"], () -> (Map[Text, Integer]), as a value () -> (Map[Text, Integer])');
    expect(printContract(functionIn(tree, '@empty'))).toBe('@empty replies ["Map[Text, Text]"], () -> (Map[Text, Text]), as a value () -> (Map[Text, Text])');
    expect(printContract(functionIn(tree, '@as'))).toBe('@as replies ["Map[Text, Text]"], () -> (Map[Text, Text]), as a value () -> (Map[Text, Text])');
  });

  it("a key that's a product: a '*' set apart is no cell's type", () => {
    expect(printContract(functionIn(tree, '@product'))).toBe('@product replies ["Map[Integer, Text]"], (Integer, Integer) -> (Map[Integer, Text]), as a value (Integer, Integer) -> (Map[Integer, Text])');
  });
});

describe('a Map — compile errors', () => {
  it('a Map takes two types', () => {
    expect(() => compileTree('m Map[Text] = {}\n@go = () -> 1\n')).toThrow("'Map[Text]': a Map takes two types, its key's and its value's: 'Map[K, V]'");
  });

  it('a written key is Text or Integer', () => {
    expect(() => compileTree('m Map[Float, Text] = {}\n@go = () -> 1\n')).toThrow("'Map[Float, Text]': a Map's key is Text or Integer, and this is Float");
  });

  it("a literal's key is Text or Integer", () => {
    expect(() => compileTree('@go = () -> { 1.5 => "a" }\n')).toThrow("a Map's key is Text or Integer, and this is Decimal");
  });

  it('a constant key named twice', () => {
    expect(() => compileTree('@go = () -> { "a" => 1, "a" => 2 }\n')).toThrow('A Map literal names the key "a" twice');
  });

  it('an empty Map bound with no written type', () => {
    expect(() => compileTree('@go = () -->\n  m = {}\n  return v: Map.size(m)\nend @go\n')).toThrow("An empty Map bound with no written type has no key or value type: write it, 'm Map[K, V] = {}'");
  });

  it('Map() bound with no written type', () => {
    expect(() => compileTree('@go = () -->\n  m = Map()\n  return v: Map.size(m)\nend @go\n')).toThrow("An empty Map bound with no written type has no key or value type");
  });

  it('mixed keys at rest with no written type', () => {
    expect(() => compileTree('@go = () -->\n  m = { "a" => 1, 2 => 1 }\n  return v: Map.size(m)\nend @go\n'))
      .toThrow("'m' is bound with no written type to a type the compiler composed, Map[Text | Integer, Integer]: write it, 'm Map[Text | Integer, Integer] = …'");
  });

  it('a put that composes, replied with no declared reply', () => {
    expect(() => compileTree('@go = (m Map[Text, Integer]) -> Map.put(m, "a", "b")\n'))
      .toThrow("'@go' replies a type the compiler composed, Map[Text, Integer | Text], with no declared reply: declare it, ': Map[Text, Integer | Text]'");
  });

  it('a value the declared type holds no value of', () => {
    expect(() => compileTree('m Map[Text, Integer] = { "a" => "b" }\n@go = () -> m\n')).toThrow("Cannot bind 'm Map[Text, Integer]' to a value that is Map[Text, Text]");
  });

  it("a writing put of a value the cell's type doesn't hold", () => {
    expect(() => compileTree('c *Map[Text, Integer] = {}\n@put! = () -> { c.put!("a", "b") }\n')).toThrow("Cannot set 'c *Map[Text, Integer]' to a value that is Map[Text, Integer | Text]");
  });

  it("a literal given to a param of another Map type", () => {
    expect(() => compileTree('f = (m Map[Text, Text]) -> Map.size(m)\n@go = () -> f({ "n" => 1 })\n'))
      .toThrow("'f()' positional arg 1: 'Map[Text, Integer]' is not assignable to 'Map[Text, Text]'");
  });

  it("a key of another type than the Map's", () => {
    expect(() => compileTree('@go = (m Map[Text, Integer]) -> Map.has?(m, 1)\n')).toThrow("'Map.has?' on Map[Text, Integer]: a key of Integer is no Text");
  });

  it('a function given no Map', () => {
    expect(() => compileTree('@go = (n Integer) -> Map.size(n)\n')).toThrow("'Map.size' takes a Map, got Integer");
  });

  it("a writing form only for a function that gives a Map", () => {
    expect(() => compileTree('c *Map[Text, Integer] = {}\n@go! = () -> { c.size! }\n')).toThrow('Map has no method `size!`');
  });

  it("a function called on a value: a value's are 'Map.f(m, …)'", () => {
    expect(() => compileTree('@go = (m Map[Text, Integer]) -> m.put("a", 1)\n')).toThrow("'m.put(…)': a Map[Text, Integer] has no method 'put'");
  });

  it("an entry is 'key => value'", () => {
    expect(() => compileTree('@go = () -> { "a" => 1, "b" }\n')).toThrow("A Map's entry is 'key => value'");
  });
});
