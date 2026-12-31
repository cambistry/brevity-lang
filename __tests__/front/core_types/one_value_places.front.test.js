import { compileTree, functionIn, printContract } from '../helpers.js';

// A place for one value takes one: not a List's spread (its length is known only as it runs), not
// several values written or replied, not a call that may reply none
// (notes/several-values-take-the-spread-2026-12-28.md).

describe('a lone spread of a List or a Map — compile errors', () => {
  it('by return, as the value, as an arrow’s, of a cell', () => {
    for (const fn of [
      '@spread = (xs List[Integer]) -> { return ...xs }',
      '@spread = (xs List[Integer]) -> { ...xs }',
      '@spread = (xs List[Integer]) -> ...xs',
    ]) expect(() => compileTree(fn)).toThrow("'...xs' spreads a List, whose length is known only as it runs: a tuple spreads");
    expect(() => compileTree(`
      c *List[Integer] = [1]
      @spread = { return ...c }
    `)).toThrow("'...c' spreads a List, whose length is known only as it runs: a tuple spreads");
  });

  it('a Map', () => {
    expect(() => compileTree(`
      @spread = (m Map[Text, Integer]) -> { return ...m }
    `)).toThrow("'...m' spreads a Map, whose keys are known only as it runs: a tuple spreads");
  });

  it('whatever gives it: a List written, a field read, an element read', () => {
    for (const [body, shown] of [
      ['@spread = { return ...[1, 2] }', '[…]'],
      ['@spread = (xs List[Integer]) -> ...[1, 2]', '[…]'],
      ['@spread = { t = T(xs: [3, 4], xss: [[5]]); return ...t.xs }', 't.xs'],
      ['@spread = { t = T(xs: [3, 4], xss: [[5]]); return ...t.xss[0] }', 't.xss[0]'],
      ['@spread = (xss List[List[Integer]]) -> { return ...xss[0] }', 'xss[0]'],
    ]) {
      expect(() => compileTree(`
        term T(xs: List[Integer], xss: List[List[Integer]])
        ${body}
      `)).toThrow(`'...${shown}' spreads a List, whose length is known only as it runs: a tuple spreads`);
    }
  });

  it('a List beside another value', () => {
    expect(() => compileTree(`
      @spread = (xs List[Integer]) -> { return 1, ...xs }
    `)).toThrow("'...xs' spreads a List, whose length is known only as it runs: a tuple spreads");
  });
});

describe('a spread that places a tuple, or forwards a call', () => {
  const tree = compileTree(`
    mk = () -> [1, 2]
    two = () -> { return 1, 2 }
    @forwardList = { return ...mk() }
    @forwardTwo = { return ...two() }
    @held = {
      ...t = (1, 2)
      return ...t
    }
  `);

  it('replies what it forwards', () => {
    expect(printContract(functionIn(tree, '@forwardList'))).toMatch(/^@forwardList replies \["List\[Integer\]"\]/);
    expect(printContract(functionIn(tree, '@forwardTwo'))).toMatch(/^@forwardTwo replies \["Integer","Integer"\]/);
    expect(printContract(functionIn(tree, '@held'))).toContain('() -> (Integer, Integer)');
  });
});

describe('several values bound to a bind of one — compile errors', () => {
  it('a tuple written, untyped, typed Anything, a cell', () => {
    for (const bind of ['x', 'x Anything']) {
      expect(() => compileTree(`
        @tuple = {
          ${bind} = (1, 2)
          return v: x
        }
      `)).toThrow("The tuple written for 'x' is 2 values, and a bind takes one (line 3). Take them apart: 'a, b = …', or hold them: '...x = …'");
    }
    expect(() => compileTree(`
      c *Anything = (1, 2, 3)
      @tuple = { return v: c }
    `)).toThrow("The tuple written for 'c' is 3 values, and a bind takes one. Take them apart: 'a, b, c = …', or hold them: '...c = …'");
  });

  it("a call's, by the same message", () => {
    expect(() => compileTree(`
      two = () -> { return 1, 2 }
      @tuple = {
        x = two()
        return v: x
      }
    `)).toThrow("'two()' replies 2 values, and a bind takes one (line 4). Take them apart: 'a, b = …', or hold them: '...x = …'");
  });

  it('a named value written for Anything is made and abandoned', () => {
    expect(() => compileTree(`
      @tuple = {
        x Anything = (a: 1)
        return v: x
      }
    `)).toThrow("'x' takes one value, and the named 'a' written for it is made and abandoned (line 3). Hold the tuple: '...x = …'");
  });

  // An `if`'s branch gives a typed bind its value, and a tuple is of no type but a shape. Anything
  // takes one, by its shape (core_types/tuple_in_anything).
  it("a tuple an if's branch gives a typed bind", () => {
    expect(() => compileTree(`
      @tuple = (c Boolean) -> {
        x Integer | Text = if (c) (2, k: "c") else "s"
        return x
      }
    `)).toThrow("Cannot bind 'x Integer | Text' to a value that is (Integer, k: Text)");
  });

  it("a tuple a later branch gives a typed bind", () => {
    expect(() => compileTree(`
      @tuple = (c Boolean) -> {
        x Integer = if (c) 3 else if (!c) 4 else (2, 4)
        return x
      }
    `)).toThrow("Cannot bind 'x Integer' to a value that is (Integer, Integer)");
  });

  it("a tuple an if's branch gives a cell's write", () => {
    expect(() => compileTree(`
      x *Integer = 0
      @set! = (c Boolean) -> { x <- if (c) 1 else (2, 3) }
    `)).toThrow("Cannot set 'x *Integer' to a value that is (Integer, Integer)");
  });
});

describe('a call that may reply none, where one value is wanted — compile errors', () => {
  const f = 'f = (c Boolean) -> { if (c) { return 5 } }';

  it("a List's element", () => {
    expect(() => compileTree(`
      ${f}
      @element = (c Boolean) -> { return [f(c)] }
    `)).toThrow("'f()' may reply no value, and a List's element is one value");
  });

  it("a call's arg, a typed bind, a cell's write, a Map's value, an interpolation's part", () => {
    for (const [body, line] of [
      ['g = (n Integer) -> n\n      @e = (c Boolean) -> g(f(c))', 3],
      ['@e = (c Boolean) -> {\n        x Integer = f(c)\n        return x\n      }', 3],
      ['n *Integer = 0\n      @e! = (c Boolean) -> { n <- f(c) }', 3],
      ['@e = (c Boolean) -> {\n        m Map[Text, Integer?] = { "a" => f(c) }\n        return m\n      }', 3],
      ['@e = (c Boolean) -> "#{f(c)}"', 2],
    ]) {
      expect(() => compileTree(`${f}
      ${body}
    `)).toThrow(`'f()' may reply no value, and this takes one value (line ${line})`);
    }
  });
});

describe('a call that may reply none, where one value is wanted, everywhere — compile errors', () => {
  const f = 'f = (c Boolean) -> { if (c) { return 5 } }';

  it("a declared reply of one value, an operand, a condition, a built-in's arg, a field's set, an untyped bind, a value claimed one type", () => {
    for (const body of [
      '@e = (c Boolean) : Integer -> f(c)',
      '@e = (c Boolean) : Integer? -> { return f(c) }',
      '@e = (c Boolean) : Integer -> { return ...f(c) }',
      '@e = (c Boolean) -> { g = (d Boolean) : Integer -> f(d); return g(c) }',
      '@e = (c Boolean) -> { return f(c) + 1 }',
      '@e = (c Boolean) -> { return -f(c) }',
      '@e = (c Boolean) -> { return f(c) == 5 }',
      '@e = (c Boolean) -> { return [f(c) ?? 1] }',
      '@e = (c Boolean) -> { return 1 ?? f(c) }',
      '@e = (c Boolean) -> { return if (c) f(c) else 1 }',
      '@e = (c Boolean) -> { return c or f(c) == 5 }',
      '@e = (c Boolean) -> { if (f(c) > 1) { return 1 }; return 2 }',
      '@e = (c Boolean) -> { return List.append([1], f(c)) }',
      '@e = (c Boolean) -> { return Math.abs(f(c)) }',
      '@e = (c Boolean) -> { xs = [1, 2]; return xs[f(c)] }',
      '@e = (c Boolean, m Map[Integer, Integer]) -> { return m[f(c)] }',
      '@e = (c Boolean) -> { x = f(c); return x }',
      '@e = (c Boolean) -> { return f(c) as Integer }',
      '@e = (c Boolean) -> { x = f(c) as Integer; return x }',
      '@e = (xs List[Integer], c Boolean) -> { s Integer = reduce(f(c), xs) (a Integer, i Integer) -> a + i; return s }',
    ]) {
      expect(() => compileTree(`${f}
      ${body}
    `)).toThrow("'f()' may reply no value, and this takes one value (line 2)");
    }
    expect(() => compileTree(`${f}
      Box = () -> *{ n *Integer = 0 }
      b = Box()
      @e! = (c Boolean) -> { b.n <- f(c) }
    `)).toThrow("'f()' may reply no value, and this takes one value (line 4)");
  });

  it("an over's List, a reduce's", () => {
    for (const body of [
      '@e = (c Boolean) -> { r List[Integer] = over(l(c)) (i Integer) -> i + 1; return r }',
      '@e = (c Boolean) -> { s Integer = reduce(0, l(c)) (a Integer, i Integer) -> a + i; return s }',
    ]) {
      expect(() => compileTree(`l = (c Boolean) -> { if (c) { return [1] } }
      ${body}
    `)).toThrow("'l()' may reply no value, and this takes one value (line 2)");
    }
  });

  it('a condition of one, an operand of not and of and', () => {
    for (const body of [
      '@e = (c Boolean) -> { if (h(c)) { return 1 }; return 2 }',
      '@e! = (c Boolean) -> { n = 0; repeat while h(c) { n = n + 1 } }',
      '@e = (c Boolean) -> { return c and h(c) }',
      '@e = (c Boolean) -> { return !h(c) }',
    ]) {
      expect(() => compileTree(`h = (c Boolean) -> { if (c) { return true } }
      ${body}
    `)).toThrow("'h()' may reply no value, and this takes one value (line 2)");
    }
  });
});

describe('a call that may reply none, as the reply, or that replies one', () => {
  const tree = compileTree(`
    f = (c Boolean) -> { if (c) { return 5 } }
    g = (c Boolean) -> { if (c) { return 5 }
      return 0 }
    @reply = (c Boolean) -> f(c)
    @forward = (c Boolean) -> { return ...f(c) }
    @declared = (c Boolean) : Integer | () -> f(c)
    @element = (c Boolean) -> { return [g(c)] }
  `);

  it('stands', () => {
    expect(printContract(functionIn(tree, '@element'))).toMatch(/^@element replies \["List\[Integer\]"\]/);
    for (const name of ['@reply', '@forward', '@declared']) expect(printContract(functionIn(tree, name))).toContain('(Boolean) -> (Integer | ())');
  });
});
