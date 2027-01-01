import { compileTree, functionIn, printContract } from '../helpers.js';

// Which calls of an actor's own code may go direct, and which functions may wait
// (notes/local-calls-go-direct-2026-12-31.md; src/direct_calls.js): a call whose target is fixed in
// the front end is marked with the arm that answers it and what its callee needs of it; every other
// call stays a message. A function may wait where its code sends a message, or calls directly one
// that may.

// The calls in `body` and the List functions' calls of their functions, in source order, each
// printed by its contract; and each function value written there.
const callsIn = (body) => {
  const out = [];
  const walk = (n, seen = new Set()) => {
    if (!n || typeof n !== 'object' || seen.has(n)) return;
    seen.add(n);
    if (Array.isArray(n)) { n.forEach(x => walk(x, seen)); return; }
    if (['FunctionCallExpr', 'DotCallExpr', 'OverExpr', 'ReduceExpr', 'SortByExpr'].includes(n.type)) out.push(n);
    for (const [k, v] of Object.entries(n)) if (k !== 'to' && k !== 'loc') walk(v, seen);
  };
  walk(body);
  return out.map(printContract);
};
const waitsOf = (tree, names, actor) => names.map(n => `${n}${printContract(functionIn(tree, n, actor)).match(/, (may wait|never waits)$/)?.[0] ?? ', not marked'}`);

describe("the calls of an actor's own code that go direct", () => {
  const source = `
    Peer = *() -->
      @ping = () -> 1
    end Peer
    Box = (x Integer) -> *{
      set = (v Integer) -> { x <- v }
    }
    box Box = Box(0)

    log *Text = ""

    double = (n Integer) -> n * 2
    who = (k Text)(:fr) -> { return fr }
    note. = () -> { log <- "#{log}a" }
    asks = () -> {
      p Peer = Peer()
      return p.ping()
    }
    relays = () -> asks() + 1
    tells! = (n Integer) -> { box <- n }
    awaits! = (n Integer) -> { box <-- n }
    fires. = () -> { log <- "#{log}#{asks()}" }
    even = (n Integer) -> if (n == 0) true else odd(n - 1)
    odd = (n Integer) -> if (n == 0) false else even(n - 1)

    @go! = (xs List[Integer]) -> {
      a = double(2)
      w = who("k")
      note...
      fires...
      f = (x Integer) -> x * a
      b = f(3)
      ys = List.map(xs, (x) -> x + 1)
      zs = over(xs, &double)
      s = reduce(0, xs) (acc Integer, x Integer) -> acc + x
      ws = List.sort(xs) (x) -> 0 - x
      return a + b + s
    }
  `;
  const tree = compileTree(source, { direct: true });

  it("an own function's call, a local lambda's and a List function's: each to its arm, with what its callee needs", () => {
    expect(callsIn(functionIn(tree, '@go!').body)).toEqual([
      'double() to self op ~double replies 1, args tagged "Integer", direct to ~double',
      'who() to self op ~who replies 1, args tagged "Text", direct to ~who with its scope',
      'note.() to self op ~note. replies 0, direct to ~note., silent',
      'fires.() to self op ~fires. replies 0, direct to ~fires., silent',
      'f() to value f replies 1, args tagged "Integer", direct to go!:f with captures',
      'over, each call\'s args tagged "Integer", direct to go!:@0',
      'over, each call\'s args tagged "Integer", direct to ~double',
      'ReduceExpr, each call\'s args tagged "Integer", "Integer", direct to go!:@1',
      'SortByExpr, each call\'s args tagged "Integer", direct to go!:@2',
    ]);
  });

  it('a function may wait where it sends a message, or calls directly one that may; a silent call and a set not written to wait are not waited on; a cycle never waits', () => {
    expect(waitsOf(tree, ['double', 'who', 'note.', 'asks', 'relays', 'tells!', 'awaits!', 'fires.', 'even', 'odd', '@go!'])).toEqual([
      'double, never waits', 'who, never waits', 'note., never waits', 'asks, may wait', 'relays, may wait',
      'tells!, never waits', 'awaits!, may wait', 'fires., may wait', 'even, never waits', 'odd, never waits', '@go!, never waits',
    ]);
  });

  it('a construction and a call on another actor stay messages', () => {
    expect(callsIn(functionIn(tree, 'asks').body)).toEqual(['Peer() to static Peer op $new, replies tagged ":~Peer"', '.ping() to value p op ping, read as "Integer"']);
  });
});

describe('a call to a lambda that replies nothing', () => {
  const source = `
    last *Integer = 0
    @go! = (xs List[Integer]) -> {
      apply! = (x Integer) -> last <- x .
      apply!(2)
      over(xs) (x Integer) -> last <- x .
      return last
    }
  `;
  const tree = compileTree(source, { direct: true });

  it('is silent, as one written so is: the caller goes on at its first wait', () => {
    expect(callsIn(functionIn(tree, '@go!').body)).toEqual([
      'apply!() to value apply! or self, args tagged "Integer", direct to go!:apply!, silent',
      'over unused, each call\'s args tagged "Integer", direct to go!:@0, silent',
    ]);
  });
});

describe('the calls that stay messages', () => {
  const tree = compileTree(`
    Box = (n Integer) -> *{
      h = () -> n
      k = () -> n + 1
      @get = () -> h() + k()
    }
    Over = Box ^ *{
      h = () -> 0
    }
    Pick = () -> *{
      f = (x Integer) -> x
      f << (x Text) -> 0
      @go = () -> f(1)
    }
    @Pub = () -> *{
      g = () -> 1
      #q = () -> 2
      @go = () -> g() + #q()
    }
    @use = (p (Integer) -> (Integer)) -> p(1)
  `, { direct: true });

  it('a function a class built on this one redeclares; one it does not goes direct', () => {
    expect(callsIn(functionIn(tree, '@get', 'Box').body)).toEqual(['h() to self op ~h replies 1', 'k() to self op ~k replies 1, direct to ~k']);
  });

  it('an overload, chosen at dispatch', () => {
    expect(callsIn(functionIn(tree, '@go', 'Pick').body)).toEqual(['f() to self op ~f replies 1, args tagged "Integer"']);
  });

  it('in a class another file may extend, each name an extender may redeclare; a name none can goes direct', () => {
    expect(callsIn(functionIn(tree, '@go', 'Pub__pub').body)).toEqual(['g() to self op ~g replies 1', '#q() to self op #q replies 1, direct to #q']);
  });

  it('a function value given as a param', () => {
    expect(callsIn(functionIn(tree, '@use').body)).toEqual(['p() to value p, args tagged "Integer"']);
  });
});

describe('with the switch off', () => {
  it('the tree is as it was: no call marked, no function', () => {
    const tree = compileTree(`
      double = (n Integer) -> n * 2
      @go = () -> double(2)
    `);
    expect([...callsIn(functionIn(tree, '@go').body), printContract(functionIn(tree, 'double'))]).toEqual([
      'double() to self op ~double replies 1, args tagged "Integer"',
      'double replies ["Integer"], (Integer) -> (Integer), as a value (Integer) -> (Integer)',
    ]);
  });
});
