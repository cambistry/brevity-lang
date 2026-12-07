import { expectBehavior, createActor, expectActorBehavior, compileSource } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// Parens are optional on a call with no args: `get`, `@get`, `bump!`, `c.total`,
// `c.inc!.total`, `c.inc!...`. A silent call never writes its dot: `fire...`,
// `c.add(2)...`. The function itself is `&get`.
// Design: notes/zero-arity-calls-2026-11-06.md.
// ═══════════════════════════════════════════════════════════════════════════════

describe('zero-arity calls without parens', () => {
  const script = `
    C = *{
      n *Integer = 0
      @a *Integer = 4
      @names *List[Text] = ["p"]
      @inc! = { n <- n + 1 }
      @add. = (i Integer) -> { n <- n + i }
      @total = () -> n
      @seven = () -> 7
    }

    x *Integer = 0
    fc = C()

    get = { return 10 }

    bump! = { x <- x + 1 }

    @pub = () -> 3

    @local = {
      v Integer = get
      return v
    }

    @tail = () -> get

    @ownPublic = {
      v Integer = @pub
      return v
    }

    @lambda = {
      f = { 7 }
      v Integer = f
      return v
    }

    @bang! = {
      bump!
      bump!
      return x
    }

    @member = {
      c = C()
      v Integer = c.seven
      return v
    }

    @onConstruction = {
      v Integer = C().seven
      return v
    }

    @cell = {
      c = C()
      v Integer = c.a
      return v
    }

    @fileCell = {
      v Integer = fc.a
      return v
    }

    @fileList = {
      l List[Text] = fc.names
      return l
    }

    @memberBang = {
      c = C()
      c.inc!
      c.inc!()
      v Integer = c.total
      return v
    }

    @chain = {
      return C().inc!.inc!.total
    }

    m *Integer = 3
    top = () -> m + 1
    D = *{ @get = () -> top() }
    @setM! = { m <- 10 }
    @fromCell = {
      p Integer = top()
      q Integer = top
      return p, q
    }
    @fromCellBare = { return top }
    @fromCellInClass = {
      d = D()
      v Integer = d.get()
      return v
    }

    @launch = {
      c = C()
      c.inc!...
      c.add(5)...
      v Integer = c.total
      return v
    }

    use Svc = "/svc" as {
      count () -> (Integer)
    }
    @go = {
      v Integer = Svc.count
      return v
    }
  `;

  it('a local function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'local', from: 'c' } },
      { output: { id: '1', re: [10], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('a local function as the tail', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'tail', from: 'c' } },
      { output: { id: '1', re: [10], ty: ['Integer'], to: 'c' } },
    );
  });

  it('an own public function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'ownPublic', from: 'c' } },
      { output: { id: '1', re: [3], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('a local holding a function literal', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'lambda', from: 'c' } },
      { output: { id: '1', re: [7], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('a bang function as a statement', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bang!', from: 'c' } },
      { output: { id: '1', re: [2], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('a member of a child', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'member', from: 'c' } },
      { output: { id: '1', re: [7], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('a member of a construction', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'onConstruction', from: 'c' } },
      { output: { id: '1', re: [7], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('a published cell, read the same way', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'cell', from: 'c' } },
      { output: { id: '1', re: [4], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('a published cell of a child the file holds', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'fileCell', from: 'c' } },
      { output: { id: '1', ty: ['Integer'], re: [4], to: 'c' } },
      { input: { id: '2', op: 'fileList', from: 'c' } },
      { output: { id: '2', ty: [['%t', 'List', ['Text']]], re: [['p']], to: 'c' } },
    );
  });

  it('a bang member as a statement', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'memberBang', from: 'c' } },
      { output: { id: '1', re: [2], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('a chain', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'chain', from: 'c' } },
      { output: { id: '1', re: [2], ty: ['Integer'], to: 'c' } },
    );
  });

  it('launching a bang member and a silent member with args', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'launch', from: 'c' } },
      { output: { id: '1', re: [6], 'ty': ['Integer'], to: 'c' } },
    );
  });

  it('a protected function computing from a cell, by its name, here and in a class', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'fromCell', from: 'c' } },
      { output: { id: '1', re: [4, 4], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '2', op: 'setM!', from: 'c' } },
      { output: expect.objectContaining({ id: '2', to: 'c' }) },
      { input: { id: '3', op: 'fromCellBare', from: 'c' } },
      { output: { id: '3', re: [11], ty: ['Integer'], to: 'c' } },
      { input: { id: '4', op: 'fromCellInClass', from: 'c' } },
      { output: { id: '4', re: [11], ty: ['Integer'], to: 'c' } },
    );
  });

  it('on a dependency: a function in its doc is called', async () => {
    await expectBehavior(script,
      { input: { id: '99', op: 'go', from: 'c' } },
      { output: expect.objectContaining({ op: 'count' }) },
      { input: { id: '1', re: [5], 'ty': ['Integer'], from: 'Svc' } },
      { output: { id: '99', re: [5], 'ty': ['Integer'], to: 'c' } },
    );
  });
});

describe('zero-arity calls at a file\'s top level, in a handler and ending a writer, and in a binding from a dependency', () => {
  const script = `
    C = *{
      @a *Integer = 0
      @inc! = { @a <- @a + 1 }
    }
    x *Integer = 0
    bump! = { x <- x + 1 }
    start! = { x <- x + 10 }
    ready = true
    c = C()
    if ready { start! } else { bump! }
    sub c.a, (v Integer) -> { bump! }

    @x = {
      v Integer = x
      return v
    }
    @poke! = { c.inc!() }
    @key! = (k Text) -> {
      x <- 100
      bump!
    }
    use Svc = "svc" as { count () -> (Integer) }
    k Integer = Svc.count
  `;

  it('the function in a dependency\'s doc is called as the file starts, in a binding at the top level', async () => {
    await createActor(script, {
      expects: [
        { output: { id: '2', op: 'count', to: 'svc' } },
        { input: { id: '2', re: [5], ty: ['Integer'] } },
        { input: { id: 'k', test: { get: '~k' }, from: 't' } },
        { output: { id: 'k', re: [5], ty: ['Integer'], to: 't' } },
      ],
    });
  });

  it('a branch at the top level, a sub handler\'s body, and a writer\'s last line each call it', async () => {
    const actor = await createActor(script, {
      expects: [
        { output: { id: '2', op: 'count', to: 'svc' } },
        { input: { id: '2', re: [5], ty: ['Integer'] } },
      ],
    });
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'x', from: 'c' } },
      { output: { id: '1', re: [11], ty: ['Integer'], to: 'c' } },
      { input: { id: '2', op: 'poke!', from: 'c' } },
      { output: expect.objectContaining({ id: '2', to: 'c' }) },
      { input: { id: '3', op: 'x', from: 'c' } },
      { output: { id: '3', re: [12], ty: ['Integer'], to: 'c' } },
      { input: { id: '4', op: [['k'], 'key!'], ty: [['Text']], from: 'c' } },
      { output: expect.objectContaining({ id: '4', to: 'c' }) },
      { input: { id: '5', op: 'x', from: 'c' } },
      { output: { id: '5', re: [101], ty: ['Integer'], to: 'c' } },
    );
  });
});

describe('zero-arity calls — errors', () => {
  it('a bare name of a function with params', () => {
    expect(() => compileSource('dbl = (x Integer) -> x * 2\n@go = { v Integer = dbl; return v }\n'))
      .toThrow(/'dbl' takes arguments — call it 'dbl\(…\)', or use &dbl/);
  });

  it('`as Function` names `&`', () => {
    expect(() => compileSource('get = { return 10 }\n@go = { g = get as Function; return 1 }\n'))
      .toThrow(/'get as Function' — the function itself is '&get'/);
  });

  it('`as Function` on an arg names `&`', () => {
    expect(() => compileSource(`
      @go = {
        x Integer = 10
        f = { x }
        s = (fn: f as Function)
        return 1
      }
    `)).toThrow("'f as Function' — the function itself is '&f'");
  });

  // A bare name is a call, so its reply goes where a function is wanted: the type says so.
  it('a function-typed field takes a bare name\'s reply, an error naming `&`', () => {
    expect(() => compileSource(`
      type Holder(fn: () -> (Integer))
      @go = {
        x Integer = 10
        f = { x }
        h Holder = Holder(fn: f)
        return 1
      }
    `)).toThrow("Type construction 'Holder(...)' named arg 'fn': 'Integer' is not assignable to '() -> (Integer)'; the function itself is '&f'");
  });

  it('a Function-typed param takes a bare name\'s reply, an error naming `&`', () => {
    expect(() => compileSource(`
      f = () -> 10
      g = (h Function) -> 1
      @go = { return g(f) }
    `)).toThrow("'g' parameter '0' is a function — use &f to pass by reference (line 4)");
  });

  it('a silent member called with its dot', () => {
    expect(() => compileSource('C = *{\n  @add. = (i Integer) -> { x Integer = i }\n}\n@go = { c = C(); c.add.(2)...; return 1 }\n'))
      .toThrow(/never writes the silent dot — write 'add\(…\)\.\.\.'/);
  });
});
