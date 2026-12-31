import { compileTree, functionIn, printContract } from '../helpers.js';

// What a call replies, decided once from the typer's reply for its function (src/typing.js
// `replyTy`, `repliesSelf`; src/call_types.js): its shape, its positional count and its named
// fields, where it has one; or that it may be the actor itself, a writer's. Every kind of call
// reads the one answer: the actor's own function, a lambda local, a function given by reference,
// a lambda given to what calls it, and a reply forwarding a call on an instance, its forwards
// and its recursion followed.
describe('what a call replies', () => {
  const tree = compileTree(`
    total *Integer = 0
    pair = () -> { return 1, 2 }
    named = () -> { return a: 1, b: "x" }
    one = (n Integer) -> n + 1
    fw = () -> ...pair()
    count = (n Integer) : Integer -> if (n == 0) 0 else count(n - 1)
    add! = (x Integer) -> { total <- total + x }
    either! = (x Integer) -> {
      if x > 0 { return x }
      total <- x
      return self
    }
    passOn! = (x Integer) -> { return add!(x) }
    Box = () -> *{
      @two = { return 1, 2 }
    }
    bx = Box()
    @calls! = {
      x, y = pair()
      :a, :b Text = named()
      u, v = fw()
      c Integer = count(3)
      e = either!(1)
      add!(2)
      passOn!(3)
      l = () -> { return 3, 4 }
      p, q = l()
      xs List[Integer] = [1, 2]
      ys = List.map(xs, &one)
      zs = List.map(xs) (w Integer) -> w * 2
      over(xs) (w Integer) -> { add!(w) }
      return x + y + u + v + c + p + q
    }
    @fw = { return ...bx.two() }
  `);
  const found = (fn, test) => {
    const out = [];
    const walk = (n) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(walk); return; }
      if (test(n)) out.push(n);
      for (const v of Object.values(n)) walk(v);
    };
    walk(fn.body);
    return out.map(printContract);
  };
  const calls = found(functionIn(tree, '@calls!'), n => n.type === 'FunctionCallExpr' && n.callee?.type === 'Identifier' && !/^(asraw|Box)/.test(n.callee.name));

  it("an own function's: its shape, positional and named", () => {
    expect(calls).toEqual(expect.arrayContaining(['pair() to self op ~pair replies 2', 'named() to self op ~named replies 0 a: b:']));
  });

  it("one forwarding another's, or calling itself: the reply it comes to", () => {
    expect(calls).toEqual(expect.arrayContaining(['fw() to self op ~fw replies 2', 'count() to self op ~count replies 1, args tagged "Integer"']));
  });

  it("a writer's, its own or one it forwards: it may be the actor, with no shape", () => {
    expect(calls).toEqual(expect.arrayContaining(['either!() to self op ~either! or self, args tagged "Integer"', 'add!() to self op ~add! or self, args tagged "Integer"', 'passOn!() to self op ~passOn! or self, args tagged "Integer"']));
  });

  it("a lambda local's: its own", () => {
    expect(calls).toEqual(expect.arrayContaining(['l() to value l replies 2']));
  });

  it('a function given by reference, or a lambda given to what calls it: its own', () => {
    expect(found(functionIn(tree, '@calls!'), n => n.type === 'FnRef')).toEqual(['&one function replies 1']);
    expect(found(functionIn(tree, '@calls!'), n => n.type === 'Function' && !n.name).filter(s => !s.startsWith(':calls!:l'))).toEqual([
      ':calls!:@0 replies 1, slots tagged "Integer", value tagged "Integer"',
      ':calls!:@1, replays on total or self, slots tagged "*"',
    ]);
  });

  it("a reply forwarding a call on an instance: the call's types", () => {
    expect(found(functionIn(tree, '@fw'), n => n.type === 'Reply' || n.type === 'Return')).toEqual([
      'reply forwards Integer, Integer, its field Integer, Integer, tagged ...',
    ]);
  });
});
