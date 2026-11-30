import { extract, compile } from '../../index.js';
import { compileSource } from '../helpers.js';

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
// ═══════════════════════════════════════════════════════════════════════════════

const compileSrc = (src) => {
  const { ast } = extract(src);
  return compile(ast);
};

describe('element-position arg checks (contains / index_of / before / after)', () => {
  it('contains with matching element type — OK', () => {
    expect(() => compileSrc(`
      @ok = () -> result: List.contains([1, 2, 3], 2)
    `)).not.toThrow();
  });

  it('contains with Text on List[Integer] — rejected', () => {
    expect(() => compileSrc(`
      @bad = () -> result: List.contains([1, 2, 3], "x")
    `)).toThrow(/contains.*not compatible with element type Integer/);
  });

  it('index_of with mismatched type — rejected', () => {
    expect(() => compileSrc(`
      @bad = () -> result: List.index_of([1, 2, 3], "x")
    `)).toThrow(/index_of.*not compatible with element type Integer/);
  });

  it('before with mismatched type — rejected', () => {
    expect(() => compileSrc(`
      @bad
        =
        ns List[Integer] = [1, 2, 3]
        n Text = "hi"
        return result: List.before(ns, n)
    `)).toThrow(/before.*not compatible with element type Integer/);
  });

  it('after with mismatched type — rejected', () => {
    expect(() => compileSrc(`
      @bad
        =
        ns List[Text] = ["a", "b"]
        x Integer = 1
        return result: List.after(ns, x)
    `)).toThrow(/after.*not compatible with element type Text/);
  });

  it('List[Anything] accepts any element type', () => {
    expect(() => compileSrc(`
      @ok
        =
        mixed List = [1, "two", true]
        return result: List.contains(mixed, "two")
    `)).not.toThrow();
  });
});

describe('replace / replace_first arg checks', () => {
  it('matching old + new — OK', () => {
    expect(() => compileSrc(`
      @ok = () -> result: List.replace([1, 2, 1], 1, 9)
    `)).not.toThrow();
  });

  it('mismatched old — rejected', () => {
    expect(() => compileSrc(`
      @bad = () -> result: List.replace([1, 2, 1], "x", 9)
    `)).toThrow(/replace.*needle type Text is not compatible with element type Integer/);
  });

  it('mismatched new — rejected', () => {
    expect(() => compileSrc(`
      @bad = () -> result: List.replace([1, 2, 1], 1, "x")
    `)).toThrow(/replace.*replacement type Text is not compatible with element type Integer/);
  });

  it('replace_first mismatch — rejected', () => {
    expect(() => compileSrc(`
      @bad = () -> result: List.replace_first([1, 2, 1], "x", 9)
    `)).toThrow(/replace_first.*needle type Text is not compatible/);
  });
});

describe('list-position arg checks (starts_with / ends_with / concat)', () => {
  it('starts_with matching list — OK', () => {
    expect(() => compileSrc(`
      @ok = () -> result: List.starts_with([1, 2, 3], [1, 2])
    `)).not.toThrow();
  });

  it('starts_with mismatched element type — rejected', () => {
    expect(() => compileSrc(`
      @bad
        =
        ns List[Integer] = [1, 2, 3]
        prefix List[Text] = ["a", "b"]
        return result: List.starts_with(ns, prefix)
    `)).toThrow(/starts_with.*element type Text is not compatible with Integer/);
  });

  it('concat mismatched — rejected', () => {
    expect(() => compileSrc(`
      @bad
        =
        a List[Integer] = [1, 2]
        b List[Text] = ["x", "y"]
        return result: List.concat(a, b)
    `)).toThrow(/concat.*element type Text is not compatible with Integer/);
  });

  it('concat non-List arg — rejected', () => {
    expect(() => compileSrc(`
      @bad = () -> result: List.concat([1, 2], "not-a-list")
    `)).toThrow(/concat.*argument must be a List, got Text/);
  });
});

describe('element-position arg checks (append / prepend single element)', () => {
  it('append matching element type — OK', () => {
    expect(() => compileSrc(`
      @ok = () -> result: List.append([1, 2], 3)
    `)).not.toThrow();
  });

  it('prepend matching element type — OK', () => {
    expect(() => compileSrc(`
      @ok = () -> result: List.prepend([2, 3], 1)
    `)).not.toThrow();
  });

  it('append with mismatched element type — rejected', () => {
    expect(() => compileSrc(`
      @bad = () -> result: List.append([1, 2, 3], "x")
    `)).toThrow(/append.*not compatible with element type Integer/);
  });

  it('prepend with mismatched element type — rejected', () => {
    expect(() => compileSrc(`
      @bad = () -> result: List.prepend([1, 2, 3], "x")
    `)).toThrow(/prepend.*not compatible with element type Integer/);
  });
});

describe('Integer-position arg checks (at / take / from / repeat / slice)', () => {
  it('at with Integer — OK', () => {
    expect(() => compileSrc(`
      @ok = () -> result: List.at([1, 2, 3], 1)
    `)).not.toThrow();
  });

  it('at with Text — rejected', () => {
    expect(() => compileSrc(`
      @bad
        =
        ns List[Integer] = [1, 2, 3]
        idx Text = "1"
        return result: List.at(ns, idx)
    `)).toThrow(/at requires an Integer index, got Text/);
  });

  it('take with Text — rejected', () => {
    expect(() => compileSrc(`
      @bad
        =
        ns List[Integer] = [1, 2, 3]
        n Text = "1"
        return result: List.take(ns, n)
    `)).toThrow(/take requires an Integer index, got Text/);
  });

  it('repeat with Text — rejected', () => {
    expect(() => compileSrc(`
      @bad
        =
        ns List[Integer] = [1, 2]
        n Text = "3"
        return result: List.repeat(ns, n)
    `)).toThrow(/repeat requires an Integer index, got Text/);
  });

  it('slice with non-Integer start — rejected', () => {
    expect(() => compileSrc(`
      @bad
        =
        ns List[Integer] = [1, 2, 3, 4, 5]
        start Text = "1"
        return result: List.slice(ns, start)
    `)).toThrow(/slice requires an Integer start, got Text/);
  });

  it('slice with non-Integer end — rejected', () => {
    expect(() => compileSrc(`
      @bad
        =
        ns List[Integer] = [1, 2, 3, 4, 5]
        stopAt Text = "4"
        return result: List.slice(ns, 1, stopAt)
    `)).toThrow(/slice requires an Integer end, got Text/);
  });
});

describe('join — restricted to List[Text]', () => {
  it('List[Text] → OK', () => {
    expect(() => compileSrc(`
      @ok = () -> result: List.join(["a", "b", "c"], "-")
    `)).not.toThrow();
  });

  it('List[Integer] — rejected', () => {
    expect(() => compileSrc(`
      @bad = () -> result: List.join([1, 2, 3], "-")
    `)).toThrow('join is only valid on List[Text], got List[Integer]');
  });

  it('List[Anything] — accepted (wildcard)', () => {
    expect(() => compileSrc(`
      @ok
        =
        mixed List = ["a", 1]
        return result: List.join(mixed, "-")
    `)).not.toThrow();
  });

  it('non-Text separator — rejected', () => {
    expect(() => compileSrc(`
      @bad
        =
        words List[Text] = ["a", "b"]
        sep Integer = 5
        return result: List.join(words, sep)
    `)).toThrow(/join separator must be Text, got Integer/);
  });
});

describe('flatten — restricted to List[List]', () => {
  it('List[List[Integer]] → OK', () => {
    expect(() => compileSrc(`
      @ok = () -> result: List.flatten([[1, 2], [3]])
    `)).not.toThrow();
  });

  it('List[Integer] — rejected', () => {
    expect(() => compileSrc(`
      @bad = () -> result: List.flatten([1, 2, 3])
    `)).toThrow('flatten is only valid on a List[List], got List[Integer]');
  });

  it('List[Anything] — accepted', () => {
    expect(() => compileSrc(`
      @ok
        =
        mixed List = [[1], "x"]
        return result: List.flatten(mixed)
    `)).not.toThrow();
  });
});

describe('error positions across statement contexts', () => {
  it('catches misuse inside Reply', () => {
    expect(() => compileSrc(`
      @bad = () -> r: List.contains([1,2,3], "x")
    `)).toThrow(/contains/);
  });

  it('catches misuse inside Assign', () => {
    expect(() => compileSrc(`
      @bad
        =
        x Boolean = List.contains([1,2,3], "x")
        return :x
    `)).toThrow(/contains/);
  });

  it('catches misuse inside ref method receiver', () => {
    expect(() => compileSrc(`
      @bad
        =
        ns *List[Integer] = [1,2,3]
        return result: ns.contains("x")
    `)).toThrow(/contains/);
  });
});

// A List or a scalar is no actor: a call on one that the parser hasn't taken as its method
// (`List.map(xs, …)`, a cell's bang form) names a method it hasn't, and is an error.
describe('a method call on a value of a built-in type', () => {
  it('a List has no method of its own beyond the List functions', () => {
    expect(() => compileSource(`
      @go = {
        xs List[Integer] = [1, 2]
        return xs.map((x Integer) -> x + 1)
      }
    `)).toThrow("'xs.map(…)': a List[Integer] has no method 'map'");
  });

  it('nor has a Text', () => {
    expect(() => compileSource(`
      @go = {
        t Text = "a"
        return t.shout()
      }
    `)).toThrow("'t.shout(…)': a Text has no method 'shout'");
  });
});
