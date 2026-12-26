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

  it('contains with Text on List[Integer] — rejected', () => {
    expect(() => compile(extract(`
      @bad = () -> result: List.contains([1, 2, 3], "x")
    `).ast)).toThrow(/contains.*not compatible with element type Integer/);
  });

  it('index_of with mismatched type — rejected', () => {
    expect(() => compile(extract(`
      @bad = () -> result: List.index_of([1, 2, 3], "x")
    `).ast)).toThrow(/index_of.*not compatible with element type Integer/);
  });

  it('before with mismatched type — rejected', () => {
    expect(() => compile(extract(`
      @bad = () -->
        ns List[Integer] = [1, 2, 3]
        n Text = "hi"
        return result: List.before(ns, n)
      end @bad
    `).ast)).toThrow(/before.*not compatible with element type Integer/);
  });

  it('after with mismatched type — rejected', () => {
    expect(() => compile(extract(`
      @bad = () -->
        ns List[Text] = ["a", "b"]
        x Integer = 1
        return result: List.after(ns, x)
      end @bad
    `).ast)).toThrow(/after.*not compatible with element type Text/);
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

  it('mismatched old — rejected', () => {
    expect(() => compile(extract(`
      @bad = () -> result: List.replace([1, 2, 1], "x", 9)
    `).ast)).toThrow(/replace.*needle type Text is not compatible with element type Integer/);
  });

  it('mismatched new composes, refused at rest', () => {
    expect(() => compile(extract(`
      @bad = () -> result: List.replace([1, 2, 1], 1, "x")
    `).ast)).toThrow("'@bad' replies a type the compiler composed, List[Integer | Text], with no declared reply");
  });

  it('replace_first mismatch — rejected', () => {
    expect(() => compile(extract(`
      @bad = () -> result: List.replace_first([1, 2, 1], "x", 9)
    `).ast)).toThrow(/replace_first.*needle type Text is not compatible/);
  });
});

describe('list-position arg checks (starts_with / ends_with / concat)', () => {
  it('starts_with matching list — OK', () => {
    expect(() => compile(extract(`
      @ok = () -> result: List.starts_with([1, 2, 3], [1, 2])
    `).ast)).not.toThrow();
  });

  it('starts_with mismatched element type — rejected', () => {
    expect(() => compile(extract(`
      @bad = () -->
        ns List[Integer] = [1, 2, 3]
        prefix List[Text] = ["a", "b"]
        return result: List.starts_with(ns, prefix)
      end @bad
    `).ast)).toThrow(/starts_with.*element type Text is not compatible with Integer/);
  });

  it('concat mismatched composes, refused at rest', () => {
    expect(() => compile(extract(`
      @bad = () -->
        a List[Integer] = [1, 2]
        b List[Text] = ["x", "y"]
        return result: List.concat(a, b)
      end @bad
    `).ast)).toThrow("'@bad' replies a type the compiler composed, List[Integer | Text], with no declared reply");
  });

  it('concat non-List arg — rejected', () => {
    expect(() => compile(extract(`
      @bad = () -> result: List.concat([1, 2], "not-a-list")
    `).ast)).toThrow(/concat.*argument must be a List, got Text/);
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

  it('append with mismatched element type composes, refused at rest', () => {
    expect(() => compile(extract(`
      @bad = () -> result: List.append([1, 2, 3], "x")
    `).ast)).toThrow("'@bad' replies a type the compiler composed, List[Integer | Text], with no declared reply");
  });

  it('prepend with mismatched element type composes, refused at rest', () => {
    expect(() => compile(extract(`
      @bad = () -> result: List.prepend([1, 2, 3], "x")
    `).ast)).toThrow("'@bad' replies a type the compiler composed, List[Integer | Text], with no declared reply");
  });
});

describe('Integer-position arg checks (at / take / from / repeat / slice)', () => {
  it('at with Integer — OK', () => {
    expect(() => compile(extract(`
      @ok = () -> result: List.at([1, 2, 3], 1)
    `).ast)).not.toThrow();
  });

  it('at with Text — rejected', () => {
    expect(() => compile(extract(`
      @bad = () -->
        ns List[Integer] = [1, 2, 3]
        idx Text = "1"
        return result: List.at(ns, idx)
      end @bad
    `).ast)).toThrow(/at requires an Integer index, got Text/);
  });

  it('take with Text — rejected', () => {
    expect(() => compile(extract(`
      @bad = () -->
        ns List[Integer] = [1, 2, 3]
        n Text = "1"
        return result: List.take(ns, n)
      end @bad
    `).ast)).toThrow(/take requires an Integer index, got Text/);
  });

  it('repeat with Text — rejected', () => {
    expect(() => compile(extract(`
      @bad = () -->
        ns List[Integer] = [1, 2]
        n Text = "3"
        return result: List.repeat(ns, n)
      end @bad
    `).ast)).toThrow(/repeat requires an Integer index, got Text/);
  });

  it('range with Text — rejected', () => {
    expect(() => compile(extract(`
      @bad = (n Text) -> result: List.range(n)
    `).ast)).toThrow(/List.range takes Integers, got Text/);
  });

  it('range is not a method of a list', () => {
    expect(() => compile(extract(`
      @bad = { ns *List[Integer] = [1, 2]; return result: ns.range(3) }
    `).ast)).toThrow();
  });

  it('slice with non-Integer start — rejected', () => {
    expect(() => compile(extract(`
      @bad = () -->
        ns List[Integer] = [1, 2, 3, 4, 5]
        start Text = "1"
        return result: List.slice(ns, start)
      end @bad
    `).ast)).toThrow(/slice requires an Integer start, got Text/);
  });

  it('slice with non-Integer end — rejected', () => {
    expect(() => compile(extract(`
      @bad = () -->
        ns List[Integer] = [1, 2, 3, 4, 5]
        stopAt Text = "4"
        return result: List.slice(ns, 1, stopAt)
      end @bad
    `).ast)).toThrow(/slice requires an Integer end, got Text/);
  });
});

describe('join — restricted to List[Text]', () => {
  it('List[Text] → OK', () => {
    expect(() => compile(extract(`
      @ok = () -> result: List.join(["a", "b", "c"], "-")
    `).ast)).not.toThrow();
  });

  it('List[Integer] — rejected', () => {
    expect(() => compile(extract(`
      @bad = () -> result: List.join([1, 2, 3], "-")
    `).ast)).toThrow('join is only valid on List[Text], got List[Integer]');
  });

  it('List[Anything] — accepted (wildcard)', () => {
    expect(() => compile(extract(`
      @ok = () -->
        mixed List = ["a", 1]
        return result: List.join(mixed, "-")
      end @ok
    `).ast)).not.toThrow();
  });

  it('non-Text separator — rejected', () => {
    expect(() => compile(extract(`
      @bad = () -->
        words List[Text] = ["a", "b"]
        sep Integer = 5
        return result: List.join(words, sep)
      end @bad
    `).ast)).toThrow(/join separator must be Text, got Integer/);
  });
});

describe('flatten — restricted to List[List]', () => {
  it('List[List[Integer]] → OK', () => {
    expect(() => compile(extract(`
      @ok = () -> result: List.flatten([[1, 2], [3]])
    `).ast)).not.toThrow();
  });

  it('List[Integer] — rejected', () => {
    expect(() => compile(extract(`
      @bad = () -> result: List.flatten([1, 2, 3])
    `).ast)).toThrow('flatten is only valid on a List[List], got List[Integer]');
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

describe('error positions across statement contexts', () => {
  it('catches misuse inside Reply', () => {
    expect(() => compile(extract(`
      @bad = () -> r: List.contains([1,2,3], "x")
    `).ast)).toThrow(/contains/);
  });

  it('catches misuse inside Assign', () => {
    expect(() => compile(extract(`
      @bad = () -->
        x Boolean = List.contains([1,2,3], "x")
        return :x
      end @bad
    `).ast)).toThrow(/contains/);
  });

  it('catches misuse inside ref method receiver', () => {
    expect(() => compile(extract(`
      @bad = () -->
        ns *List[Integer] = [1,2,3]
        return result: ns.contains("x")
      end @bad
    `).ast)).toThrow(/contains/);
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
