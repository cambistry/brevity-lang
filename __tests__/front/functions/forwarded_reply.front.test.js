import { compileTree, functionIn } from '../helpers.js';

// One value is taken only where one is asked for: a field among others, or a named one.
describe('a call of several values in a reply of more than it', () => {
  it('a field among others takes one value', () => {
    expect(() => compileTree(`
      pair = () -> { return 1, 2 }
      @f = { return pair(), 3 }
    `)).toThrow("'pair()' replies 2 values, and this takes one value");
  });

  it('a named field takes one value', () => {
    expect(() => compileTree(`
      pair = () -> { return 1, 2 }
      @f = { return r: pair() }
    `)).toThrow("'pair()' replies 2 values, and this takes one value");
  });

  it('a map\'s function gives one value for each element', () => {
    expect(() => compileTree(`
      pair = (x Integer) -> { return x, x }
      @f = {
        xs List[Integer] = [1, 2]
        return List.map(xs, (x Integer) -> ...pair(x))
      }
    `)).toThrow("'pair()' replies 2 values, and this takes one value");
  });

  it('a reduce\'s function gives one value for each element', () => {
    expect(() => compileTree(`
      pair = (x Integer) -> { return x, x }
      @f = {
        xs List[Integer] = [1, 2]
        t Integer = reduce 0, xs, (a Integer, x Integer) -> { return ...pair(x) }
        t
      }
    `)).toThrow("'pair()' replies 2 values, and this takes one value");
  });
});

// A bind takes one value, of each branch where its value is an `if`: a branch's call is asked
// what it replies as any value is.
describe('a bind of an if whose branches call functions of several values', () => {
  it('a typed bind takes one value', () => {
    expect(() => compileTree(`
      pair = () -> { return 1, 2 }
      other = () -> { return 3, 4 }
      @go = (n Integer) -> {
        v Integer = if (n == 0) pair() else other()
        return v
      }
    `)).toThrow("'pair()' replies 2 values, and this takes one value");
  });

  it('an untyped bind takes one value', () => {
    expect(() => compileTree(`
      pair = () -> { return 1, 2 }
      other = () -> { return 3, 4 }
      @go = (n Integer) -> {
        v = if (n == 0) 0 else other()
        return ...v
      }
    `)).toThrow("'other()' replies 2 values, and a bind takes one (line 5). Take them apart: 'a, b = …', or hold them: '...v = …'");
  });
});

// A call through a function value whose type replies several values, spread (\`return ...f(a)\`),
// forwards them whole, as an own function's call does; and a lambda given as a call's arg is a
// function of its own, so its spread of one such call forwards it too.
describe('a forward through a function value, and from a lambda given as an arg', () => {
  const tree = compileTree(`
    both = (x Anything) -> { return x, k: x }
    run = (f (Anything) -> (Anything, k: Anything), a Anything) -> { return ...f(a) }
    one = (f (Anything) -> (Anything), a Anything) -> { return f(a) }
    @go = (a Anything) -> { return ...run((b Anything) -> { return ...both(b) }, a) }
  `);
  const reply = (fn) => fn.body.find(s => s.type === 'Reply' || s.type === 'Return');

  it("a function param's call of several values is a reply forwarded whole", () => {
    expect(reply(functionIn(tree, 'run')).fields).toEqual([expect.objectContaining({ spread: true, localObject: true })]);
  });

  it("one of one value replies it as it is", () => {
    expect(reply(functionIn(tree, 'one')).fields[0].spread).toBeUndefined();
  });

  it("a lambda given as an arg forwards its call's whole reply", () => {
    // \`@go\`'s own reply forwards \`run(…)\`'s, bound first: the lambda is its first arg.
    const [bound] = functionIn(tree, '@go').body;
    expect(reply(bound.value.args[0]).fields).toEqual([expect.objectContaining({ spread: true, localObject: true })]);
  });
});
