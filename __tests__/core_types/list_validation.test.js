import { extract, compile } from '../../index.js';
import { compileSource, expectBehavior } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// List method element-type validation — compile-time rejection of mismatches.
//
// `_bv_eq` would silently fall through to identity for cross-type comparisons,
// so a typo like `List.contains([1,2,3], "x")` would always return false rather
// than telling the user it's wrong. validate.js rejects these at compile time.
//
// Wildcards: `List[Anything]` accepts any element; `Anything` matches anything.
// Anything that can't be inferred at the validate stage is allowed through —
// the rule is "reject confidently-known mismatches", not "require explicit types".
//
// A function that puts an element (append, prepend, replace's new one, concat's) composes the
// List's element in transit: the value is refused only at rest, unless its type is written
// (notes/map-and-collection-literals-2026-12-26.md).
// ═══════════════════════════════════════════════════════════════════════════════

describe('element-position arg checks (contains / index_of / before / after)', () => {
  it('contains with matching element type — OK', () => {
    expect(() => compile(extract(`
      @ok = () -> result: List.contains([1, 2, 3], 2)
    `).ast)).not.toThrow();
  });

  it('List[Anything] accepts any element type', () => {
    expect(() => compile(extract(`
      @ok = () -->
        mixed List = [1, "two", true]
        return result: List.contains(mixed, "two")
      end @ok
    `).ast)).not.toThrow();
  });
});

describe('replace / replace_first arg checks', () => {
  it('matching old + new — OK', () => {
    expect(() => compile(extract(`
      @ok = () -> result: List.replace([1, 2, 1], 1, 9)
    `).ast)).not.toThrow();
  });

});

describe('list-position arg checks (starts_with / ends_with / concat)', () => {
  it('starts_with matching list — OK', () => {
    expect(() => compile(extract(`
      @ok = () -> result: List.starts_with([1, 2, 3], [1, 2])
    `).ast)).not.toThrow();
  });

});

describe('element-position arg checks (append / prepend single element)', () => {
  it('append matching element type — OK', () => {
    expect(() => compile(extract(`
      @ok = () -> result: List.append([1, 2], 3)
    `).ast)).not.toThrow();
  });

  it('prepend matching element type — OK', () => {
    expect(() => compile(extract(`
      @ok = () -> result: List.prepend([2, 3], 1)
    `).ast)).not.toThrow();
  });

});

describe('Integer-position arg checks (at / take / from / repeat / slice)', () => {
  it('at with Integer — OK', () => {
    expect(() => compile(extract(`
      @ok = () -> result: List.at([1, 2, 3], 1)
    `).ast)).not.toThrow();
  });

});

describe('join — restricted to List[Text]', () => {
  it('List[Text] → OK', () => {
    expect(() => compile(extract(`
      @ok = () -> result: List.join(["a", "b", "c"], "-")
    `).ast)).not.toThrow();
  });

  it('List[Anything] — accepted (wildcard)', () => {
    expect(() => compile(extract(`
      @ok = () -->
        mixed List = ["a", 1]
        return result: List.join(mixed, "-")
      end @ok
    `).ast)).not.toThrow();
  });

});

describe('flatten — restricted to List[List]', () => {
  it('List[List[Integer]] → OK', () => {
    expect(() => compile(extract(`
      @ok = () -> result: List.flatten([[1, 2], [3]])
    `).ast)).not.toThrow();
  });

  it('List[Anything] — accepted', () => {
    expect(() => compile(extract(`
      @ok = () -->
        mixed List = [[1], "x"]
        return result: List.flatten(mixed)
      end @ok
    `).ast)).not.toThrow();
  });
});

// A List's element is one value (notes/tuple-is-the-supertype-of-terms-2026-12-19.md): values
// written together, or a function's several, aren't one; a term is.
describe('a List of tuples', () => {
  it('a field of a tuple bound in the function is a value: the List stands', () => {
    expect(() => compileSource(`
      @go = (cs List[Text]) -> List.map(cs) (c Text) -> {
        ...t = (c, k: 2)
        t.k
      }
    `)).not.toThrow();
  });

  it('a value in parens is the value: a List of it stands', () => {
    expect(() => compileSource(`
      @go = {
        xs = [(1)]
        return xs
      }
    `)).not.toThrow();
  });
});

// A term is one value, its fields named: a List function whose function gives one builds a List
// of it (notes/tuple-is-the-supertype-of-terms-2026-12-19.md).
describe('a List of a term', () => {
  const script = `
    term P(Text, k: Integer)
    @go = (cs List[Text]) -> List.map(cs, (c Text) -> P(c, k: 2))
  `;

  it('a List function whose function gives one builds it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { go: ['a', 'b'] }, ty: ['%t', 'List', ['Text', 'Text']], fr: 'c' } },
      { output: { id: '1', re: [['a', { k: 2 }], ['b', { k: 2 }]], ty: ['%t', 'List', [':P', ':P']], to: 'c' } });
  });
});
