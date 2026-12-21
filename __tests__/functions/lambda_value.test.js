import { expectBehavior, createActor } from '../helpers.js';

// A lambda as a value is its address, relative to its actor, tagged with its
// signature; one in a `*Function` cell is tagged `Function`. Its address is under the
// scope it's written in: `:lam:g` for a local named function of `lam`'s, `:@0` for a
// lambda at the actor's level; one that captures a name, each construction its own, its id last
// (`:lamCaptures:g:1`). A call through the value reaches the lambda, and so
// does a request to its address (notes/from-names-the-sending-scope-2026-11-29.md).

describe('a lambda as a value', () => {
  const script = `
    transform *Function = (x Integer) -> x * 3
    h *() -> (Integer) = () -> 0
    @keep! = (n Integer) -> { h <- () -> n + 3 }
    @later = { return h() }
    @lam = { g = (k Integer) -> k + 1; return &g }
    @lamCaptures = (n Integer) -> {
      g = (x Integer) -> x + n
      return &g
    }
    @lamWritten = (n Integer) -> {
      return (x Integer) -> x + n
    }
    @overloadCaptures = (n Integer) -> {
      g = ((x Integer) -> x + n, else -> 0)
      return &g
    }
    @rep = {
      g = ((x Integer) -> x - 1, else -> -1)
      return &g
    }
    @apply = (n Integer) -> { r Integer = transform(n); return r }
    @local = (n Integer) -> { g = (k Integer) -> k + 1; r Integer = g(n); return r }
    @innerTail = {
      w = () -> {
        q = () -> 4
        q()
      }
      return w()
    }
    @innerReturn = {
      w = () -> {
        q = () -> 5
        return q()
      }
      return w()
    }
    @innerCaptures = (n Integer) -> {
      w = (m Integer) -> {
        q = (j Integer) -> j + m
        return q(n)
      }
      return w(1)
    }

    @one = () -> { { 1 } }
    @noop = () -->
      { }
    end @noop
  `;

  it('a lambda in a *Function cell is its address, tagged Function', async () => {
    await expectBehavior(script,
      { input: { id: '1', test: { get: '~transform' }, fr: 't' } },
      { output: { id: '1', re: '#<:@0>', ty: 'Function', to: 't' } },
    );
  });

  it('a local lambda replied is its address, tagged with its signature', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'lam', fr: 't' } },
      { output: { id: '2', re: '#<:lam:g>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }], to: 't' } },
    );
  });

  it('one that captures a name is tagged by what it computes from it: by reference, written as the reply, an overload', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { lamCaptures: 10 }, ty: 'Integer', fr: 't' } },
      { output: { id: '1', re: '#<:lamCaptures:g:1>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }], to: 't' } },
      { input: { id: '2', op: { lamWritten: 10 }, ty: 'Integer', fr: 't' } },
      { output: { id: '2', re: '#<:lamWritten:@0:1>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }], to: 't' } },
      { input: { id: '3', op: { overloadCaptures: 10 }, ty: 'Integer', fr: 't' } },
      { output: { id: '3', re: '#<:overloadCaptures:@0>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }, { args: ['Anything'], re: ['Integer'], writes: false }], to: 't' } },
    );
  });

  it('a request to a lambda\'s address reaches it', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: { g: 4 }, ty: 'Integer', to: ':lam:g', fr: 't' } },
      { output: { id: '5', re: 5, ty: 'Integer', to: 't', fr: ':lam:g' } },
    );
  });

  it("a request to an overload's address reaches its clauses", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'rep', fr: 't' } },
      { output: { id: '1', re: '#<:rep:@0>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }, { args: ['Anything'], re: ['Integer'], writes: false }], to: 't' } },
      { input: { id: '2', op: { '@0': 7 }, ty: 'Integer', to: ':rep:@0', fr: 't' } },
      { output: { id: '2', re: 6, ty: 'Integer', to: 't', fr: ':rep:@0' } },
      { input: { id: '3', op: { '@0': 'a' }, ty: 'Text', to: ':rep:@0', fr: 't' } },
      { output: { id: '3', re: -1, ty: 'Integer', to: 't', fr: ':rep:@0' } },
      { input: { id: '4', op: { overloadCaptures: 10 }, ty: 'Integer', fr: 't' } },
      { output: { id: '4', re: '#<:overloadCaptures:@0>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }, { args: ['Anything'], re: ['Integer'], writes: false }], to: 't' } },
      { input: { id: '5', op: { '@0': 5 }, ty: 'Integer', to: ':overloadCaptures:@0', fr: 't' } },
      { output: { id: '5', re: 15, ty: 'Integer', to: 't', fr: ':overloadCaptures:@0' } },
    );
  });

  it("a call through a cell's lambda reaches it", async () => {
    await expectBehavior(script,
      { input: { id: '3', op: { apply: 2 }, ty: 'Integer', fr: 't' } },
      { output: { id: '3', ty: 'Integer', re: 6, to: 't' } },
    );
  });

  it("a call through a cell typed as a function's signature, first and after a write capturing a name", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'later', fr: 't' } },
      { output: { id: '1', re: 0, ty: 'Integer', to: 't' } },
      { input: { id: '2', op: { 'keep!': 10 }, ty: 'Integer', fr: 't' } },
      { output: { id: '2', re: '#<:>', ty: '*', to: 't' } },
      { input: { id: '3', op: 'later', fr: 't' } },
      { output: { id: '3', re: 13, ty: 'Integer', to: 't' } },
    );
  });

  it('a call through a local lambda reaches it', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: { local: 2 }, ty: 'Integer', fr: 't' } },
      { output: { id: '4', ty: 'Integer', re: 3, to: 't' } },
    );
  });

  it("a lambda's own local function, called as its value, returned, and reading the names around it", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'innerTail', fr: 't' } },
      { output: { id: '1', ty: 'Integer', re: 4, to: 't' } },
      { input: { id: '2', op: 'innerReturn', fr: 't' } },
      { output: { id: '2', ty: 'Integer', re: 5, to: 't' } },
      { input: { id: '3', op: { innerCaptures: 10 }, ty: 'Integer', fr: 't' } },
      { output: { id: '3', ty: 'Integer', re: 11, to: 't' } },
    );
  });

  // A function written as a reply, a braced body's or a lineal body's tail (`{ 1 }`, `{ }`), is a
  // lambda as a value too: its address, tagged with its signature, and a function of that
  // signature in the document.
  describe('a function written as a reply', () => {
    it('is its address, tagged with its signature', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: 'one', fr: 't' } },
        { output: { id: '1', re: '#<:one:@0>', ty: ['%f', { re: ['Integer'], writes: false }], to: 't' } },
        { input: { id: '2', op: 'noop', fr: 't' } },
        { output: { id: '2', re: '#<:noop:@0>', ty: ['%f', { re: [], writes: false }], to: 't' } },
      );
    });

    it('a request to its address reaches it', async () => {
      await expectBehavior(script,
        { input: { id: '3', op: 'one', fr: 't' } },
        { output: { id: '3', re: '#<:one:@0>', ty: ['%f', { re: ['Integer'], writes: false }], to: 't' } },
        { input: { id: '4', op: '@0', to: ':one:@0', fr: 't' } },
        { output: { id: '4', re: 1, ty: 'Integer', to: 't', fr: ':one:@0' } },
      );
    });
  });
});

// A lambda calls an imported function as the function around it does: a request to
// the service, sent from the lambda's own address.
describe('a lambda calling an imported function', () => {
  const remotes = [{ path: 'S', service: { public: { ping: [{ args: ['Integer'], re: ['Integer'], writes: false }] } } }];
  const script = `
    use S::ping
    @g = {
      f = (n Integer) -> { r Integer = ping(n); return r }
      x Integer = f(1)
      return x
    }
  `;

  it('sends the request and replies its answer', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: 'a', op: 'g', fr: 'c' } },
        { output: { id: '1', op: { ping: 1 }, ty: 'Integer', to: 'S', fr: ':g:f' } },
        { input: { id: '1', re: 5, ty: 'Integer', to: ':g:f', fr: 'S' } },
        { output: { id: 'a', re: 5, ty: 'Integer', to: 'c' } },
      ],
    });
  });
});

// A lambda passed into an instance is its address as the instance sees it: under the actor
// around it, `#<..:r:@0>`, one `..` a level. A call through it there goes up to the lambda.
describe('a lambda passed to an instance', () => {
  const script = `
    J = () -> *{
      @g = (f () -> (Integer)) -> { return f() }
    }
    K = () -> *{
      j = J()
      @f = (f () -> (Integer)) -> { return f() }
      @bound = (f () -> (Integer)) -> {
        v = f()
        return v
      }
      @named = (f () -> (Integer)) -> { return k: f() }
      @typed = (f () -> (Integer)) -> {
        v Integer = f()
        return v
      }
      @whole = (f () -> (Integer)) -> { f() }
      @withArg = (f (Integer) -> (Integer)) -> { return f(2) }
      @down = (f () -> (Integer)) -> { return j.g(f) }
      @byName = (by: () -> (Integer)) -> { return by() }
      @base = { return 100 }
      @withNamed = (f (Integer, k: Integer) -> (Integer)) -> { return f(1, k: 2) }
    }
    k = K()
    @bare = { return k.f(() -> 1) }
    @bound = { return k.bound(() -> { return 2 }) }
    @named = { return k.named(() -> 3) }
    @typed = { return k.typed(() -> 8) }
    @whole = { return k.whole(() -> 9) }
    @captures = (n Integer) -> { return k.withArg((x Integer) -> x + n) }
    @local = {
      g = () -> 5
      return k.f(&g)
    }
    @twoDown = { return k.down(() -> 6) }
    @byName = { return k.byName(by: () -> 7) }
    viaParam = (c K) -> { return c.f(() -> 4) }
    @param = { return viaParam(k) }
    @callback = { return k.f(() -> k.base()) }
    @callbackTwoDown = { return k.down(() -> k.base() + 1) }
    applyNamed = (f (Integer, k: Integer) -> (Integer)) -> { return f(1, k: 2) }
    applyNamedOnly = (f (k: Integer) -> (Integer)) -> { return f(k: 5) }
    @namedArg = { return applyNamed((x Integer, k: Integer) -> { return x + k }) }
    @namedArgOnly = { return applyNamedOnly((k: Integer) -> k) }
    @namedArgViaInstance = { return k.withNamed((x Integer, k: Integer) -> x * 10 + k) }
    helper = () : Integer -> { return 14 }
    @byFnName = { return k.f(&helper) }
    term Held(fn: (Integer) -> (Integer))
    Keeper = () -> *{
      h *Held = Held(fn: (x Integer) -> 0)
      @keep! = (f (Integer) -> (Integer)) -> { h <- Held(fn: f) }
      @later = (x Integer) -> { return h.fn(x) }
    }
    keeper = Keeper()
    @kept! = {
      g = ((x Integer) -> x - 1, else -> -1)
      keeper.keep!(&g)
    }
    @keptWith! = (d Integer) -> {
      g = ((x Integer) -> x - d, else -> -1)
      keeper.keep!(&g)
    }
    @later = (x Integer) -> { return keeper.later(x) }
    twice = (n Integer) -> n * 2
    @keptPlain! = { keeper.keep!(&twice) }
  `;

  it('a private function by name; an overload kept by the instance and called later, one capturing a name of ours, and a plain private function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'byFnName', fr: 'c' } },
      { output: { id: '1', re: 14, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'kept!', fr: 'c' } },
      { output: { id: '2', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '3', op: { later: 7 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: 6, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: { 'keptWith!': 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '4', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '5', op: { later: 7 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '5', re: 4, ty: 'Integer', to: 'c' } },
      { input: { id: '6', op: 'keptPlain!', fr: 'c' } },
      { output: { id: '6', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '7', op: { later: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '7', re: 10, ty: 'Integer', to: 'c' } },
    );
  });

  it('called in the instance\'s function: bare, bound, named, typed, as its value; with an arg, capturing a name of ours', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bare', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'bound', fr: 'c' } },
      { output: { id: '2', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'named', fr: 'c' } },
      { output: { id: '3', re: { k: 3 }, ty: { k: 'Integer' }, to: 'c' } },
      { input: { id: '4', op: 'typed', fr: 'c' } },
      { output: { id: '4', re: 8, ty: 'Integer', to: 'c' } },
      { input: { id: '5', op: 'whole', fr: 'c' } },
      { output: { id: '5', re: 9, ty: 'Integer', to: 'c' } },
      { input: { id: '6', op: { captures: 10 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '6', re: 12, ty: 'Integer', to: 'c' } },
    );
  });

  it('a local named function, passed on to the instance\'s own instance, given by name, and to an instance held as a param', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'local', fr: 'c' } },
      { output: { id: '1', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'twoDown', fr: 'c' } },
      { output: { id: '2', re: 6, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'byName', fr: 'c' } },
      { output: { id: '3', re: 7, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'param', fr: 'c' } },
      { output: { id: '4', re: 4, ty: 'Integer', to: 'c' } },
    );
  });

  it('calling back into the instance that calls it, and from that instance\'s own instance', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'callback', fr: 'c' } },
      { output: { id: '1', re: 100, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'callbackTwoDown', fr: 'c' } },
      { output: { id: '2', re: 101, ty: 'Integer', to: 'c' } },
    );
  });

  it('called with a named arg: by a private function, by name alone, and by the instance', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'namedArg', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'namedArgOnly', fr: 'c' } },
      { output: { id: '2', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'namedArgViaInstance', fr: 'c' } },
      { output: { id: '3', re: 12, ty: 'Integer', to: 'c' } },
    );
  });
});

// A lambda given to an instance other than as a call's arg is written as the instance sees it
// too, where it crosses in: a construction's arg, a field of a value. One the
// instance keeps is called after the call that gave it, its holder found then (one `..` a level,
// notes/lambda-address-from-an-instance-2026-12-09.md). One it replies to us comes back a `..` less.
describe('a lambda given to an instance other than as a call\'s arg', () => {
  const script = `
    term R(g: () -> (Integer))
    term H(fn: () -> (Integer))
    fs *List[() -> (Integer)] = [() -> 1]
    K = (f () -> (Integer)) -> *{
      @call = { return f() }
      @get = { return f }
    }
    N = (by: () -> (Integer)) -> *{
      @call = { return by() }
    }
    M = (f () -> (Integer)) -> *{
      k = K(f)
      @call = { return k.call() }
    }
    L = () -> *{
      h *H = H(fn: () -> 0)
      @viaField = (r R) -> { return r.g() }
      @keep! = (f () -> (Integer)) -> { h <- H(fn: f) }
      @later = { return h.fn() }
    }
    J = () -> *{ @ask = (l L) -> { return l.later() } }
    l = L()
    j = J()
    @built = {
      k = K(() -> 1)
      return k.call()
    }
    @builtNamed = {
      k = N(by: () -> 2)
      return k.call()
    }
    @passedOn = {
      m = M(() -> 3)
      return m.call()
    }
    @captures = (n Integer) -> {
      k = K(() -> n + 1)
      return k.call()
    }
    @inLambda = {
      w = () -> K(() -> 7).call()
      return w()
    }
    @back = {
      k = K(() -> 8)
      g = k.get()
      return g()
    }
    @field = { return l.viaField(R(g: () -> 4)) }
    @keep! = (n Integer) -> { l.keep!(() -> n + 6) }
    @later = { return l.later() }
    @viaOther = { return j.ask(l) }
    fh *H = H(fn: () -> 5)
    @fileKeep! = (n Integer) -> { fh <- H(fn: () -> n + 3) }
    @fileLater = { return fh.fn() }
    @inList = {
      g = fs[0]
      if (g) { return g() }
      return 0
    }
  `;

  it('a term\'s field in a file cell, first and then written, the lambda capturing a name of ours', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'fileLater', fr: 'c' } },
      { output: { id: '1', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { 'fileKeep!': 10 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '3', op: 'fileLater', fr: 'c' } },
      { output: { id: '3', re: 13, ty: 'Integer', to: 'c' } },
    );
  });

  it('an element of a List in a file cell', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'inList', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it('a construction\'s arg, positional and named; passed on to the instance\'s own construction; capturing a name of ours; in a lambda; replied back to us', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'built', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'builtNamed', fr: 'c' } },
      { output: { id: '2', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'passedOn', fr: 'c' } },
      { output: { id: '3', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: { captures: 20 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '4', re: 21, ty: 'Integer', to: 'c' } },
      { input: { id: '5', op: 'inLambda', fr: 'c' } },
      { output: { id: '5', re: 7, ty: 'Integer', to: 'c' } },
      { input: { id: '6', op: 'back', fr: 'c' } },
      { output: { id: '6', re: 8, ty: 'Integer', to: 'c' } },
    );
  });

  it('a field of a value; kept and called later, by us and through another instance', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'field', fr: 'c' } },
      { output: { id: '1', re: 4, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { 'keep!': 10 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '3', op: 'later', fr: 'c' } },
      { output: { id: '3', re: 16, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'viaOther', fr: 'c' } },
      { output: { id: '4', re: 16, ty: 'Integer', to: 'c' } },
    );
  });
});
