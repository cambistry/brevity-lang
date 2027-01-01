import { compileTree, functionIn, printContract } from '../helpers.js';

// Every call is a message to an address (notes/every-call-is-a-message-2026-12-24.md): its `to`
// and its op, written once in the front end from the callee's binding (src/call_to.js, src/wire.js).
// What is outside self has a name: an actor of this program by its declaration, an enclosing
// actor's function by its bare name; an own function's call, and `class`, are self's.

// The reads and writes of an enclosing actor's cells in `body`, in source order, by their contract.
const outsideIn = (body) => {
  const out = [];
  const walk = (n, seen = new Set()) => {
    if (!n || typeof n !== 'object' || seen.has(n)) return;
    seen.add(n);
    if (Array.isArray(n)) { n.forEach(x => walk(x, seen)); return; }
    if (['Identifier', 'RefRead', 'OuterSet'].includes(n.type) && n.to) out.push(n);
    for (const [k, v] of Object.entries(n)) if (!['to', 'loc', 'binding'].includes(k)) walk(v, seen);
  };
  walk(body);
  return out.map(printContract);
};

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
    Pair = (n Integer) -> *{
      @get = { return n }
    }
    Pair << (t Text) -> *{
      @get = { return 0 }
    }
    Shape = Function()
    Shape << (side Integer) -> *{
      @area = { return side * side }
    }
    @W = () -> *{
      k Integer = 100
      @f = { return k }
      In = () -> *{
        @r = { return @f() + helper(1) }
        @s! = {
          total <- total + k
          return k
        }
      }
    }
    @go = (k Actor) -> {
      b Box = Box(1)
      p = Pair("a")
      s = Shape(3)
      g = (x Integer) -> x + 1
      h = &helper
      return b.get(), Counter.inc(), g(2), helper(3), (k as Box)(4), h(5)
    }
  `);

  it('is to self: an own function, by its wire label; `class` is self\'s class, sent `$new`', () => {
    expect(callsIn(functionIn(tree, '@twice', 'Box').body)).toEqual(['@get() to self op get replies 1']);
    expect(callsIn(functionIn(tree, '@copy', 'Box').body)).toEqual(['Box() to self class op $new, args tagged "Integer", replies tagged ":~Box"']);
  });

  it('is static to an actor of this program, by its declaration: a class constructed (one with constructor clauses too), a singleton called on; a value held, a function reference too', () => {
    expect(callsIn(functionIn(tree, '@go').body)).toEqual([
      'Box() to static Box op $new, args tagged "Integer", replies tagged ":~Box"',
      'Pair() to static Pair op $new, args tagged "Text", replies tagged ":~Pair"',
      'Shape() to static Shape op $new, args tagged "Integer", replies tagged "Shape"',
      '.get() to value b op get, read as "Integer"',
      '.inc() to static Counter_singleton op inc, read as "Integer"',
      'g() to value g replies 1, args tagged "Integer"',
      'helper() to self op ~helper replies 1, args tagged "Integer"',
      'k() to value k op $new, args tagged "Integer", replies tagged "*"',
      'h() to value h, args tagged "Integer"',
    ]);
  });

  it("is static to an enclosing actor's function, by its bare name and the actor declaring it", () => {
    expect(callsIn(functionIn(tree, '@r', 'In').body)).toEqual(['@f() to static @f in W__pub, 1 up op f', 'helper() to static helper in (file), 2 up op ~helper, args tagged "Integer"']);
  });

  it("is static to an enclosing actor's cell, read or written, by its bare name and the actor declaring it", () => {
    expect(outsideIn(functionIn(tree, '@s!', 'In').body)).toEqual([
      'total <- to static total in (file), 2 up, tagged "Integer"',
      'total to static total in (file), 2 up',
      'k to static k in W__pub, 1 up',
      'k to static k in W__pub, 1 up',
    ]);
  });
});

describe("a call of another program's", () => {
  const DOC = {
    public: { get: ['=f', { re: 'Integer', writes: false }] },
    ':Counter': {
      public: { $new: ['=f', { args: 'Integer', re: ['&', ':Counter'], writes: false }] },
      instance: { public: { get: ['=f', { re: 'Integer', writes: false }] } },
    },
  };
  const RAW = { public: { get: ['=f', { re: 'Integer', writes: false }] } };
  const remotes = [{ path: './svc', service: DOC }, { path: './raw', service: RAW }];
  const tree = compileTree(`
    use Svc = "./svc"
    use :Counter = "./svc"
    use Raw = "./raw"
    Coerced = Raw as (a: Integer) -> *{ get () -> (value: Integer) }
    @go = {
      c Counter = Counter(1)
      r = Coerced(a: 5)
      return Svc.get(), c.get()
    }
  `, { remotes });

  it('is static to its address, written out whole: a coercion of a dependency, to the dependency; an instance of its class is a value', () => {
    expect(callsIn(functionIn(tree, '@go').body)).toEqual([
      'Counter() to static ./svc:Counter op $new, args tagged "Integer", replies tagged "./svc:Counter"',
      'Coerced() to static ./raw op $new, args tagged { a: "Integer" }, replies tagged "Coerced"',
      '.get() to static ./svc op get, read as "Integer"',
      '.get() to value c op get, read as "Integer"',
    ]);
  });
});

// A call on what a call on an actor replies: its receiver is that reply, waited for, its one value
// (`to.reply`), on every target alike.
describe("a call on an actor's reply", () => {
  const tree = compileTree(`
    Box = (n Integer) -> *{
      @get = { return n }
    }
    Maker = () -> *{
      @make = (n Integer) -> Box(n)
    }
    @go = {
      m = Maker()
      return m.make(1).get()
    }
  `);

  it('is to the reply of the call it is made on; the call on the held actor is to its value', () => {
    expect(callsIn(functionIn(tree, '@go').body)).toEqual([
      'Maker() to static Maker op $new, replies tagged ":~Maker"',
      '.get() to value (expression) reply op get, read as "Integer"',
      '.make() to value m op make, read as ":~Box"',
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
    expect(callsIn(functionIn(tree, '@go').body)).toEqual(['Integer(), args tagged "Integer"']);
  });
});

// A layer's calls and cells (notes/a-layer-s-call-addresses-2026-12-28.md): its own names, and
// those a lower layer answers, are to self, which falls down to the layer that answers (the
// actor's `forwards`); `base::` is delegated to the base layer, self kept; a cell an extender may
// redeclare is read and written to self, late.
describe("a layer's call and cell", () => {
  const tree = compileTree(`
    @T = () -> *{} ^ {
      total *Integer = 5
      h = () -> 1
      @a = { x Integer = h(); return x }
      @readTotal = () -> total
    }
    @U = @T ^ {
      total *Integer = base::total + 6
      h = () -> { x Integer = base::h() + 10; return x }
      @bumpParent! = { base::total <- base::total + 100 }
    }
    @V = @T ^ {
      @viaH = { x Integer = h(); return x }
      @bump! = { total <- total + 1 }
    }
  `);
  const block = (name) => tree.actors.find(a => a.name === name);

  it("is to self for its own name; its own cell, which an extender may redeclare, late", () => {
    expect(callsIn(functionIn(tree, '@a', 'T_singleton').body)).toEqual(['h() to self op ~h replies 1']);
    expect(outsideIn(functionIn(tree, '@readTotal', 'T_singleton').body)).toEqual(['total to self total late']);
  });

  it("is to self for a name a lower layer answers, which the actor forwards to that layer", () => {
    expect(callsIn(functionIn(tree, '@viaH', 'V_singleton').body)).toEqual(['h() to self op ~h']);
    expect(outsideIn(functionIn(tree, '@bump!', 'V_singleton').body)).toEqual(['total <- to self total late, tagged "Integer"', 'total to self total late']);
    expect(printContract(block('V_singleton'))).toBe('V_singleton, forwards ~h to T_singleton ["Integer"], a to T_singleton ["Integer"], readTotal to T_singleton ["Integer"], cell ~total to T_singleton "Integer"');
  });

  it("is static to the base layer for base::, delegated: a call, a cell read and written, in a function and an initializer", () => {
    expect(callsIn(functionIn(tree, 'h', 'U_singleton').body)).toEqual(['h() to static h in T_singleton, base op ~h']);
    expect(outsideIn(functionIn(tree, '@bumpParent!', 'U_singleton').body)).toEqual(['total <- to static total in T_singleton, base, tagged "Integer"', 'total to static total in T_singleton, base']);
    expect(outsideIn(block('U_singleton').initBody)).toEqual(['total to static total in T_singleton, base']);
    // A cell it redeclares is its own: none forwarded.
    expect(printContract(block('U_singleton'))).toBe('U_singleton, forwards a to T_singleton ["Integer"], readTotal to T_singleton ["Integer"]');
  });
});
