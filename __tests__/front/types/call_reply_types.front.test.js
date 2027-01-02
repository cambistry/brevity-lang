import { compileTree, functionIn, printBinds, printContract } from '../helpers.js';

// A call's reply is its type wherever the call or its bind is read
// (notes/every-name-is-typed-2026-12-08.md): a file-level name bound to a call is typed by its
// reply, as a local is, and so are the calls on what it holds.
describe("a call's reply, its type where it's read", () => {
  const tree = compileTree(`
    Counter = (n Integer) -> *{ @get = () -> n }
    mk = () -> Counter(10)
    sq = (x Integer) -> x * x
    fb = mk()
    r = sq(1)
    @made = { v = fb.get(); return v }
    @local = { c = mk(); v = c.get(); return v }
    @arith = { return r + 1 }
  `);
  const file = tree.actors.find(a => a.name === null);

  it('a file-level name bound to a call, the reply its type', () => {
    expect((file.stateVarDecls || []).filter(d => ['fb', 'r'].includes(d.name)).map(d => printContract(d.declares))).toEqual([
      'fb Counter',
      'r Integer',
    ]);
  });

  it('a call on an instance a function makes, held at file level or in a body', () => {
    expect([...printBinds(functionIn(tree, '@made').body, ['v']), ...printBinds(functionIn(tree, '@local').body, ['v'])]).toEqual([
      'v Integer',
      'v Integer',
    ]);
  });

  it('a file-level call bind read in arithmetic', () => {
    expect(functionIn(tree, '@arith').body.map(printContract)).toEqual([
      'reply forwards nothing, its field nothing, tagged "Integer"',
    ]);
  });
});

describe("a call's reply, its type where it's read — compile errors", () => {
  it('a call on a file-level instance a function makes, bound to a type it doesn\'t reply', () => {
    expect(() => compileTree(`
      Counter = (n Integer) -> *{ @get = () -> value: n }
      mk = () -> Counter(10)
      fb = mk()
      @made = { :value Text = fb.get(); return value }
    `)).toThrow("Cannot bind 'value Text' to 'fb.get()' — it can return Integer there");
  });

  it('a call on a file-level instance a function makes, standing alone as the reply', () => {
    expect(() => compileTree(`
      Counter = (n Integer) -> *{ @get = () -> value: n }
      mk = () -> Counter(10)
      fb = mk()
      @alone = { fb.get() }
    `)).toThrow("'fb.get()' gives several values, standing alone as the reply");
  });
});

// A class's call its remote parent answers (a published param, \`n\`) replies its document's type.
describe('a call a remote parent answers', () => {
  const tree = compileTree(`
    use :T = "svc"
    @U = T ^ (k Integer) -> *{
      super(n: k * 2)
    }
    @param = { u = @U(5); x = u.n(); return x }
  `, {
    remotes: [{ path: 'svc', service: {
      ':T': {
        public: { $new: [{ args: [{ n: 'Integer' }], re: [':T'], writes: false }] },
        instance: { public: { n: [{ re: ['Integer'], writes: false }] } },
      },
    } }],
  });

  it('its published param, read into an untyped bind', () => {
    expect(printBinds(functionIn(tree, '@param').body, ['x'])).toEqual(['x Integer']);
  });
});

// A silent function's type needs no walk of its body: a call of it there has it.
describe('a silent function firing itself', () => {
  const tree = compileTree(`
    n *Integer = 0
    each. = (k Integer) -> {
      if (k > 0) {
        n <- n + k
        each(k - 1)...
      }
    }
    @go! = { each(3)...; return n }
  `);

  it('its call of itself replies nothing, as a call of it from outside does', () => {
    const call = functionIn(tree, 'each.').body[1].expr.then.body[2].call;
    expect([printContract(call), printContract(call.callee.binding), printContract(functionIn(tree, '@go!').body[0].call)]).toEqual([
      'each.() to self op ~each. replies 0, args tagged "Integer"',
      'each. (Integer) => .',
      'each.() to self op ~each. replies 0, args tagged "Integer"',
    ]);
  });
});

// \`self\` in a class's function is an instance of the class, as a reply of it whole is: a slot of a
// reply holding it is the class, so a call on the name it's bound to has its ops.
describe("a self slot in a class's reply", () => {
  const tree = compileTree(`
    Box = () -> *{
      @pair = { return (self, 5) }
      @get = { return 7 }
    }
    @localPair = {
      b = Box()
      (a, k) = b.pair()
      v Integer = a.get()
      return (v, k)
    }
    @own = { return (self, 5) }
  `);

  it("is the class, its tag an actor's; the file actor's is an actor", () => {
    expect([printContract(functionIn(tree, '@pair', 'Box')), printContract(functionIn(tree, '@own'))]).toEqual([
      '@pair replies ["Actor","Integer"], () -> (Box, Integer), as a value () -> (Box, Integer)',
      '@own replies ["Actor","Integer"], () -> (Actor, Integer), as a value () -> (Actor, Integer)',
    ]);
  });
});


// A call of another actor's overloaded op is typed by the profile its args reach, as a call of an
// own overload is, not by every profile's reply.
describe("a call of another actor's overloaded op, the reply of the profile it reaches", () => {
  const tree = compileTree(`
    use S = "/s"
    use :f = "/s"
    @one = (n Integer) -> S.f(n)
    @member = (n Integer) -> f(n)
    @bound = (n Integer) -> {
      v = S.f(n)
      return v + 1
    }
    @pair = (a Text) -> {
      x, k = S.f(a, "b")
      return k
    }
  `, { remotes: [{ path: '/s', service: { public: { f: [{ args: ['Integer'], re: ['Integer'], writes: false }, { args: ['Text', 'Text'], re: ['Text', 'Integer'], writes: false }] } } }] });

  it('one value, replied alone, by the op destructured, and bound', () => {
    expect(printContract(functionIn(tree, '@one'))).toBe('@one replies ["Integer"], (Integer) -> (Integer), as a value (Integer) -> (Integer)');
    expect(printContract(functionIn(tree, '@member'))).toBe('@member replies ["Integer"], (Integer) -> (Integer), as a value (Integer) -> (Integer)');
    expect(printBinds(functionIn(tree, '@bound').body, ['v'])).toEqual(['v Integer']);
  });

  it('two values, each bound', () => {
    expect(printBinds(functionIn(tree, '@pair').body, ['x', 'k'])).toEqual(['x Text', 'k Integer']);
  });
});
