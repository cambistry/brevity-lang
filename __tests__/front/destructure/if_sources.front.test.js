import { compileTree, functionIn, printContract, printSlot } from '../helpers.js';

// A destructure of an `if` takes apart its branch's whole reply, as a destructure of a call
// takes apart the call's: the `if` is typed by its branches' replies, and its names are checked
// against each.
describe('a destructure of an if of calls of several values', () => {
  it('the if is typed by its branches\' replies, each its whole reply', () => {
    const tree = compileTree(`
      pair = () -> { return 1, 2 }
      other = () -> { return 3, 4 }
      named = (k Integer) -> { return a: k, b: k + 1 }
      @nested = (m Integer) -> {
        x, y = if (m == 0) pair() else if (m == 1) other() else pair()
        return x + y
      }
      @byName = (m Integer) -> {
        :a, :b = if (m == 0) named(1) else named(10)
        return a + b
      }
      @held = (m Integer) -> {
        ...t = if (m == 0) pair() else other()
        x, y = t
        return x + y
      }
    `);
    const d = functionIn(tree, '@nested').body.find(s => s.type === 'DestructureAssign');
    expect(printContract(d.source)).toBe('if (Integer, Integer) tuple');
    expect(printContract(d.source.else)).toBe('if (Integer, Integer) tuple');
    expect(d.pattern.map(printSlot)).toEqual(['x Integer decoded', 'y Integer decoded']);
    const n = functionIn(tree, '@byName').body.find(s => s.type === 'DestructureAssign');
    expect(printContract(n.source)).toBe('if (a: Integer, b: Integer) tuple');
    const h = functionIn(tree, '@held').body.find(s => s.type === 'Assign' && s.value?.type === 'IfExpr');
    expect(printContract(h.value)).toBe('if (Integer, Integer) tuple');
  });

  it('of branches of different shapes, each name typed by its slot in each', () => {
    const tree = compileTree(`
      pair = () -> { return 1, 2 }
      tri = () -> { return 5, 6, 7 }
      named = (k Integer) -> { return a: k, b: k }
      named3 = (k Integer) -> { return a: k, b: "b", c: k }
      @rest = (m Integer) -> {
        x, ... = if (m == 0) pair() else tri()
        return x
      }
      @names = (m Integer) -> {
        :a, :b = if (m == 0) named(1) else named3(2)
        return a
      }
    `);
    const r = functionIn(tree, '@rest').body.find(s => s.type === 'DestructureAssign');
    expect(printContract(r.source)).toBe('if (Integer, Integer) | (Integer, Integer, Integer) tuple');
    expect(r.pattern.filter(p => p.name).map(printSlot)).toEqual(['x Integer decoded']);
    const n = functionIn(tree, '@names').body.find(s => s.type === 'DestructureAssign');
    expect(printContract(n.source)).toBe('if (a: Integer, b: Integer) | (a: Integer, b: Text, c: Integer) tuple');
    expect(n.pattern.map(printSlot)).toEqual(['a Integer decoded', 'b Integer | Text decoded']);
  });

  it('of a call whose returns differ in shape, as of an if', () => {
    const tree = compileTree(`
      shapes = (m Integer) -> {
        if (m == 0) { return a: 1, b: 1 }
        return a: 2, b: "b", c: 4
      }
      @go = (m Integer) -> {
        :a, :b = shapes(m)
        return a
      }
    `);
    const d = functionIn(tree, '@go').body.find(s => s.type === 'DestructureAssign');
    expect(d.pattern.map(p => printSlot(p).replace(/^asraw\d+_/, ''))).toEqual(['a Integer decoded', 'b Integer | Text decoded']);
  });

  it('in a file\'s body, the cell holding the if', () => {
    const tree = compileTree(`
      pair = () -> { return 1, 2 }
      other = () -> { return 3, 4 }
      flag Boolean = true
      p Integer, q Integer = if (flag) pair() else other()
      @go = { p + q }
    `);
    const file = tree.actors.find(a => a.name == null);
    const held = file.initBody.find(s => s.type === 'StateAssign' && s.value?.type === 'IfExpr');
    expect(printContract(held.value)).toBe('if (Integer, Integer) tuple');
  });

  it('an if of one value each is no tuple', () => {
    const tree = compileTree(`
      @go = (m Integer) -> {
        x = if (m == 0) 1 else 2
        return x
      }
    `);
    const a = functionIn(tree, '@go').body.find(s => s.type === 'Assign' && s.name === 'x');
    expect(printContract(a.value)).toBe('if Integer');
  });

  it('more names than a branch gives', () => {
    expect(() => compileTree(`
      pair = () -> { return 1, 2 }
      other = () -> { return 3, 4 }
      @go = (m Integer) -> {
        x, y, z = if (m == 0) pair() else other()
        return z
      }
    `)).toThrow('Arity mismatch: a branch of the if gives 2 positional values, and this destructure takes 3');
  });

  it('more names than a branch gives, in a file\'s body', () => {
    expect(() => compileTree(`
      pair = () -> { return 1, 2 }
      other = () -> { return 3, 4 }
      flag Boolean = true
      p, q, r = if (flag) pair() else other()
      @go = { r }
    `)).toThrow('Arity mismatch: a branch of the if gives 2 positional values, and this destructure takes 3');
  });

  it('fewer names than a branch gives', () => {
    expect(() => compileTree(`
      pair = () -> { return 1, 2 }
      tri = () -> { return 1, 2, 3 }
      @go = (m Integer) -> {
        x, y = if (m == 0) pair() else tri()
        return y
      }
    `)).toThrow('Arity mismatch: a branch of the if gives 3 positional values, and this destructure takes 2');
  });

  it('a branch of one value', () => {
    expect(() => compileTree(`
      pair = () -> { return 1, 2 }
      @go = (m Integer) -> {
        x, y = if (m == 0) pair() else 5
        return y
      }
    `)).toThrow('Arity mismatch: a branch of the if gives 1 positional value, and this destructure takes 2');
  });

  it('no else: its branch is null', () => {
    expect(() => compileTree(`
      pair = () -> { return 1, 2 }
      @go = (m Integer) -> {
        x, y = if (m == 0) pair()
        return y
      }
    `)).toThrow('Arity mismatch: a branch of the if gives 1 positional value, and this destructure takes 2');
  });

  it('a typed name a branch gives another type', () => {
    expect(() => compileTree(`
      pair = () -> { return 1, 2 }
      other = () -> { return 3, 4 }
      @go = (m Integer) -> {
        x Text, y Integer = if (m == 0) pair() else other()
        return y
      }
    `)).toThrow("Cannot bind 'x Text' to the if: a branch can give Integer there");
  });

  it('a typed named item a branch gives another type', () => {
    expect(() => compileTree(`
      named = () -> { return a: 1, b: 2 }
      texts = () -> { return a: "x", b: 3 }
      @go = (m Integer) -> {
        :a Integer, :b = if (m == 0) named() else texts()
        return b
      }
    `)).toThrow("Cannot bind 'a Integer' to the if: a branch can give Integer | Text there");
  });

  it('a name a branch doesn\'t give', () => {
    expect(() => compileTree(`
      named = () -> { return a: 1, b: 2 }
      @go = (m Integer) -> {
        :a, :q = if (m == 0) named() else named()
        return q
      }
    `)).toThrow("Cannot destructure 'q' from the if: a branch gives no named 'q'");
  });

  it('a branch that returns', () => {
    expect(() => compileTree(`
      pair = () -> { return 1, 2 }
      other = () -> { return 3, 4 }
      @go = (c Boolean, d Boolean) -> {
        x, y = if (c) {
          if (d) { return 5, 6 }
          pair()
        } else other()
        return x + y
      }
    `)).toThrow("A branch of an 'if' used as a value can't return");
  });

  it('a branch that writes, in a function that doesn\'t', () => {
    expect(() => compileTree(`
      k *Integer = 0
      pair = () -> { return 1, 2 }
      other = () -> { return 3, 4 }
      @go = (c Boolean) -> {
        x, y = if (c) {
          k <- 5
          pair()
        } else other()
        return x + y
      }
    `)).toThrow("'@go' writes (k <- …), so it must be named '@go!' or '@go.'");
  });
});
