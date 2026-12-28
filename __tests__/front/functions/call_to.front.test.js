import { compileTree, functionIn, printContract } from '../helpers.js';

// Every call is a message to an address (notes/every-call-is-a-message-2026-12-24.md): its `to`
// and its op, written once in the front end from the callee's binding (src/call_to.js, src/wire.js).
// What is outside self has a name: an actor of this program by its declaration, an enclosing
// actor's function by its bare name; an own function's call, and `class`, are self's.

// The calls in `body`, in source order, each printed by its contract.
const callsIn = (body) => {
  const out = [];
  const walk = (n, seen = new Set()) => {
    if (!n || typeof n !== 'object' || seen.has(n)) return;
    seen.add(n);
    if (Array.isArray(n)) { n.forEach(x => walk(x, seen)); return; }
    if (n.type === 'FunctionCallExpr' || n.type === 'DotCallExpr') out.push(n);
    for (const [k, v] of Object.entries(n)) if (k !== 'to' && k !== 'loc') walk(v, seen);
  };
  walk(body);
  return out.map(printContract);
};

describe("a call of this program's own", () => {
  const tree = compileTree(`
    total *Integer = 7
    helper = (n Integer) -> n + 1
    Counter = *{
      @inc = { return 1 }
    }
    Box = (n Integer) -> *{
      @get = { return n }
      @twice = { return @get() * 2 }
      @copy = { return class(n) }
    }
    @W = () -> *{
      k Integer = 100
      @f = { return k }
      In = () -> *{
        @r = { return @f() + helper(1) }
      }
    }
    @go = (k Actor) -> {
      b Box = Box(1)
      g = (x Integer) -> x + 1
      h = &helper
      return b.get(), Counter.inc(), g(2), helper(3), k(4), h(5)
    }
  `);

  it('is to self: an own function, by its wire label; `class` is self\'s class, sent `$new`', () => {
    expect(callsIn(functionIn(tree, '@twice', 'Box').body)).toEqual(['@get() to self op get replies 1']);
    expect(callsIn(functionIn(tree, '@copy', 'Box').body)).toEqual(['Box() to self class op $new']);
  });

  it('is static to an actor of this program, by its declaration: a class constructed, a singleton called on; a value held, a function reference too', () => {
    expect(callsIn(functionIn(tree, '@go').body)).toEqual([
      'Box() to static Box op $new',
      '.get() to value b op get',
      '.inc() to static Counter_singleton op inc',
      'g() to value g replies 1',
      'helper() to self op ~helper replies 1',
      'k() to value k op $new',
      'h() to value h',
    ]);
  });

  it("is static to an enclosing actor's function, by its bare name and the actor declaring it", () => {
    expect(callsIn(functionIn(tree, '@r', 'In').body)).toEqual(['@f() to static @f in W__pub op f', 'helper() to static helper in (file) op ~helper']);
  });
});

describe("a call of another program's", () => {
  const DOC = {
    public: { get: [{ re: ['Integer'], writes: false }] },
    ':Counter': {
      public: { $new: [{ args: ['Integer'], re: [':Counter'], writes: false }] },
      instance: { public: { get: [{ re: ['Integer'], writes: false }] } },
    },
  };
  const remotes = [{ path: './svc', service: DOC }];
  const tree = compileTree(`
    use Svc = "./svc"
    use :Counter = "./svc"
    @go = {
      c Counter = Counter(1)
      return Svc.get(), c.get()
    }
  `, { remotes });

  it('is static to its address, written out whole; an instance of its class is a value', () => {
    expect(callsIn(functionIn(tree, '@go').body)).toEqual([
      'Counter() to static ./svc:Counter op $new',
      '.get() to static ./svc op get',
      '.get() to value c op get',
    ]);
  });
});

describe("a builtin's call", () => {
  const tree = compileTree(`
    @go = (t Text) -> {
      return Integer(3)
    }
  `);

  it('is no message: it has no address', () => {
    expect(callsIn(functionIn(tree, '@go').body)).toEqual(['Integer()']);
  });
});
