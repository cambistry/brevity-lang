import { compile } from '../front/helpers.js';
import { extract } from '../../index.js';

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
});

describe('replace / replace_first arg checks', () => {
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
  it('List[Integer] — rejected', () => {
    expect(() => compile(extract(`
      @bad = () -> result: List.join([1, 2, 3], "-")
    `).ast)).toThrow('join is only valid on List[Text], got List[Integer]');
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
  it('List[Integer] — rejected', () => {
    expect(() => compile(extract(`
      @bad = () -> result: List.flatten([1, 2, 3])
    `).ast)).toThrow('flatten is only valid on a List[List], got List[Integer]');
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
