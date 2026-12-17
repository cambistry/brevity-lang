import { compileSource, expectBehavior } from '../helpers.js';

// An `as` on a call's arg (`f(x as T)`) passes x as T, as `y = x as T; f(y)` does:
// an actor's projection to T. The arg is bound first (src/validate.js hoistArgAs). A type's
// construction takes its args as a call does, so `T(n: k as Integer)` is checked the same way.

describe('as in an argument', () => {
  const script = `
    use Svc = "./svc" as {
      take (Point) -> ()
      put (p: Point) -> ()
    }
    term Point(Integer, Integer)
    C = *(x Integer) -> { as Point = () -> Point(x, x) }
    pass = (p Point) -> { Svc.take(p) }
    @inArg = {
      c = C(3)
      Svc.take(c as Point)
    }
    @bound = {
      c = C(4)
      q = c as Point
      Svc.take(q)
    }
    @named = {
      c = C(5)
      Svc.put(p: c as Point)
    }
    @own = {
      c = C(6)
      pass(c as Point)
    }
    @inBranch = (n Integer) -> {
      if (n > 0) {
        c = C(n)
        pass(c as Point)
      }
      return n
    }
  `;

  it("an actor's projection, passed as an arg", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'inArg', fr: 'c' } },
      { output: expect.objectContaining({ op: { take: [3, 3] }, ty: ':Point', to: './svc' }) },
    );
  });

  it('the same as binding it first', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bound', fr: 'c' } },
      { output: expect.objectContaining({ op: { take: [4, 4] }, ty: ':Point', to: './svc' }) },
    );
  });

  it('as a named arg', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'named', fr: 'c' } },
      { output: expect.objectContaining({ op: { put: { p: [5, 5] } }, to: './svc' }) },
    );
  });

  it('to an own function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'own', fr: 'c' } },
      { output: expect.objectContaining({ op: { take: [6, 6] }, ty: ':Point', to: './svc' }) },
    );
  });

  it('in a branch, where the branch runs', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { inBranch: 7 }, ty: 'Integer', fr: 'c' } },
      { output: expect.objectContaining({ op: { take: [7, 7] }, ty: ':Point', to: './svc' }) },
      { input: { id: '2', op: { inBranch: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 0, ty: 'Integer', to: 'c' } },
    );
  });
});

describe('as in a type construction\'s arg', () => {
  const script = `
    term Ticket(status: Text, n: Integer)
    bump = (t Ticket, k Decimal) -> Ticket(status: t.status, n: k as Integer)
    @fraction = {
      x Ticket = bump(Ticket(status: "a", n: 1), 2.5)
      return x
    }
  `;

  it('renders the value as the field\'s type', async () => {
    await expectBehavior(script,
      { input: { id: '1', test: { op: { '~bump': [{ status: 'a', n: 1 }, 7.0] }, ty: [':Ticket', 'Decimal'] }, fr: 't' } },
      { output: { id: '1', re: { status: 'a', n: 7 }, ty: ':Ticket', to: 't' } },
    );
  });

  it('fails where it can\'t, and the call fails with it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'fraction', fr: 'c' } },
      { output: { id: '1', ex: { fraction: 'error' }, to: 'c' } },
    );
  });

  it('is judged at compile time, as an as anywhere is', () => {
    expect(() => compileSource(`
      term Ticket(status: Text, n: Integer)
      bump = (t Ticket, k Text) -> Ticket(status: t.status, n: k as Integer)
      @go = () -> 1
    `)).toThrow('Cannot render Text as Integer — no such rendering, so this \'as\' can only fail');
  });
});
