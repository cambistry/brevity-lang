import { compileTree } from '../helpers.js';

describe('a read before its declaration — validation', () => {
  it('a direct read', () => {
    expect(() => compileTree('b Integer = a\na *Integer = 1\n@v = () -> b\n'))
      .toThrow(/'a' is read before its declaration \(by 'b'\) — declare 'a' above it/);
  });

  it('a cycle', () => {
    expect(() => compileTree('x Integer = y\ny *Integer = x\n@v = () -> x\n'))
      .toThrow(/'y' is read before its declaration \(by 'x'\)/);
  });

  it('a read in a function the block calls', () => {
    expect(() => compileTree('a *Integer = 0\nmark! = { a <- r }\nmark!()\nr Integer = 5\n@v = () -> a\n'))
      .toThrow(/'r' is read before its declaration \(by 'mark!\(…\)', through 'mark!'\)/);
  });

  it('a write in a function the block calls', () => {
    expect(() => compileTree('mark! = { late <- 1 }\nmark!()\nlate *Integer = 0\n@v = () -> late\n'))
      .toThrow(/'late' is written before its declaration \(by 'mark!\(…\)', through 'mark!'\)/);
  });

  it('a read through a chain of calls', () => {
    expect(() => compileTree('g = () -> late\nh = { return g() }\nx Integer = h()\nlate *Integer = 1\n@v = () -> x\n'))
      .toThrow(/'late' is read before its declaration \(by 'x', through 'h' → 'g'\)/);
  });

  it('a read in a function handed to `over`', () => {
    expect(() => compileTree('nx = (i Integer) -> { return i + late }\nr List[Integer] = over([1, 2], &nx)\nlate *Integer = 1\n@v = () -> r\n'))
      .toThrow(/'late' is read before its declaration \(by 'r', through 'nx'\)/);
  });

  it('a read in a lambda handed to `over`', () => {
    expect(() => compileTree('r List[Integer] = over([1, 2], (v Integer) -> v + late)\nlate *Integer = 1\n@v = () -> r\n'))
      .toThrow(/'late' is read before its declaration \(by 'r'\)/);
  });

  // A function passed to another actor may be called back while the call waits: it runs at
  // the passing line.
  it('a read in a function passed to another actor', () => {
    expect(() => compileTree(`
      use S = "./s" as { f (() -> (Integer)) -> (Integer) }
      fn = () -> r
      x Integer = S.f(&fn)
      r Integer = 5
      @x = () -> x
    `)).toThrow(/'r' is read before its declaration \(by 'x', through 'fn'\)/);
  });

  it('a read in a lambda passed to another actor', () => {
    expect(() => compileTree(`
      use S = "./s" as { f (() -> (Integer)) -> (Integer) }
      x Integer = S.f(() -> r)
      r Integer = 5
      @x = () -> x
    `)).toThrow(/'r' is read before its declaration \(by 'x'\)/);
  });

  it("a cell passed to a child's constructor", () => {
    expect(() => compileTree('Child = (t Integer) -> *{\n  @seen = () -> t\n}\nkid = Child(total)\ntotal *Integer = 0\n@v = () -> 1\n'))
      .toThrow(/'total' is read before its declaration \(by 'kid'\)/);
  });

  it('in a class body', () => {
    expect(() => compileTree('C = () -> *{\n  b Integer = a\n  a *Integer = 1\n  @b = () -> b\n}\n@v = () -> 1\n'))
      .toThrow(/'a' is read before its declaration \(by 'b'\)/);
  });
});

// A body runs in text order too: a cell of its own is read or written only below its line.
describe("a read before its declaration in a body — validation", () => {
  it('a direct read', () => {
    expect(() => compileTree(`
@body = {
  k = c
  c *Integer = 5
  return k: k
}
`)).toThrow(/'c' is read before its declaration \(by 'k'\) — declare 'c' above it/);
  });

  it('a read in a local function the line calls', () => {
    expect(() => compileTree(`
@body = {
  f = () -> c
  x = f()
  c *Integer = 5
  return x: x
}
`)).toThrow(/'c' is read before its declaration \(by 'x', through 'f'\)/);
  });

  it('a read in a nested block', () => {
    expect(() => compileTree(`
@body = (n Integer) -> {
  if (n > 0) {
    y = c + n
    c *Integer = 2
    return y: y
  }
  return y: 0
}
`)).toThrow(/'c' is read before its declaration \(by 'y'\)/);
  });

  it('a read in the parallel assignment that declares it', () => {
    expect(() => compileTree(`
@body = {
  c *Integer, k = 5, c
  return k: k
}
`)).toThrow(/'c' is read before its declaration \(by 'c, k'\)/);
  });
});

describe('a class constructed before a cell its construction reads — validation', () => {
  it('using the child above that cell', () => {
    expect(() => compileTree([
      'Outer = () -> *{',
      '  Inner = () -> *{',
      '    seen Integer = late',
      '    @seen = () -> seen',
      '  }',
      '  i = Inner()',
      '  v Integer = i.seen()',
      '  late *Integer = 7',
      '  @x = () -> v',
      '}',
      '@v = () -> 1',
      '',
    ].join('\n'))).toThrow(/'i' is used before 'late' is declared, and its construction reads 'late' \(by 'v'\) — use 'i' below 'late'/);
  });

  it('using it through a function the block calls', () => {
    expect(() => compileTree('W = () -> *{\n  s Integer = total\n  @s = () -> s\n}\nkid = W()\nask = { return kid.s() }\nn Integer = ask()\ntotal *Integer = 4\n@v = () -> n\n'))
      .toThrow(/'kid' is used before 'total' is declared, and its construction reads 'total' \(by 'n', through 'ask'\)/);
  });

  it('constructed through a function, it is waited for, so the read is an error', () => {
    expect(() => compileTree('W = () -> *{\n  s Integer = total\n  @s = () -> s\n}\nmk = { return W() }\nkid = mk()\ntotal *Integer = 4\n@v = () -> 1\n'))
      .toThrow(/'total' is read before its declaration \(by 'kid', through 'mk' → 'W'\)/);
  });

  it("its arguments are read on the spot", () => {
    expect(() => compileTree('W = (n Integer) -> *{\n  s Integer = total + n\n  @s = () -> s\n}\nkid = W(late)\ntotal *Integer = 4\nlate *Integer = 1\n@v = () -> 1\n'))
      .toThrow(/'late' is read before its declaration \(by 'kid'\)/);
  });
});
