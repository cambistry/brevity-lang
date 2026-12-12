import { expectBehavior, compileSource } from '../helpers.js';

// Param-capability sigils on function parameters — write-cap (*Type) for
// scalars, types, and collections passed to lambdas. The call-site `*name`
// is the explicit grant marker mirroring the param sigil. By-val (no sigil)
// passes the current value; *Type with *name grants live-cell write capability.
//
// Read-only ref params (&Type) and the matching restrictions land in a
// follow-up commit. Per notes/capability-sigils-2026-05-06.md.
//
// Actor references are out of scope for this convention — bare names work
// as today (see classes/peer.test.js, classes/peer_list.test.js).

// ── Scalar — *Integer ────────────────────────────────────────────────────────

describe('param capabilities — *Integer write-cap on lambda', () => {
  const script = `
    @bumpOnce! = () -->
      n *Integer = 0
      bump! = (x *Integer) -> { x <- x + 1 }
      bump!(*n)
      return result: n
    end @bumpOnce!

    @bumpTwice! = () -->
      n *Integer = 0
      bump! = (x *Integer) -> { x <- x + 1 }
      bump!(*n)
      bump!(*n)
      return result: n
    end @bumpTwice!
  `;

  it('*Integer param mutates caller cell when granted *n', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bumpOnce!', from: 'c' } },
      { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 1 }, to: 'c' } },
    );
  });

  it('repeated *Integer grants accumulate on caller cell', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'bumpTwice!', from: 'c' } },
      { output: { id: '2', 'ty': { result: 'Integer' }, re: { result: 2 }, to: 'c' } },
    );
  });
});

// ── Type — *Point ────────────────────────────────────────────────────────────

describe('param capabilities — *Point write-cap on lambda', () => {
  const script = `
    term Point(Integer, Integer)

    @replace! = () -->
      coords = *Point(0, 0)
      reset! = (p *Point) -> { p <- Point(7, 8) }
      reset!(*coords)
      return :coords
    end @replace!
  `;

  it('whole-cell replace via *Point grant propagates to caller', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'replace!', from: 'c' } },
      { output: { id: '1', 'ty': { coords: ':Point' }, re: { coords: [7, 8] }, to: 'c' } },
    );
  });
});

// ── Collection — *List[Integer] ───────────────────────────────────────────

describe('param capabilities — *List write-cap on lambda', () => {
  // Whole-cell replacement (`xs <- [...]`) is the supported propagation
  // pattern for collection refs through *List params, paralleling scalar
  // and type behavior.
  const script = `
    @whole_replace! = () -->
      ns *List[Integer] = [1, 2, 3]
      reset! = (xs *List[Integer]) -> {
        xs <- [9, 8, 7]
      }
      reset!(*ns)
      return :ns
    end @whole_replace!
  `;

  it('whole-cell replace via *List grant propagates to caller', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'whole_replace!', from: 'c' } },
      { output: { id: '1', 'ty': { ns: ['%t', 'List', ['Integer', 'Integer', 'Integer']] }, re: { ns: [9, 8, 7] }, to: 'c' } },
    );
  });
});

// ── Negative cases ───────────────────────────────────────────────────────────

describe('param capabilities — compile errors', () => {
  it('passing *Integer ref without grant marker → compile error', () => {
    expect(() => compileSource(`
      @test = () -->
        n *Integer = 0
        bump! = (x *Integer) -> { x <- x + 1 }
        bump!(n)
        return result: n
      end @test
    `)).toThrow();
  });

  it('granting * on a non-ref local → compile error', () => {
    expect(() => compileSource(`
      @test = () -->
        n Integer = 0
        bump! = (x *Integer) -> { x <- x + 1 }
        bump!(*n)
        return result: n
      end @test
    `)).toThrow(/not a ref cell/);
  });

  it('granting * to a by-val parameter → compile error', () => {
    expect(() => compileSource(`
      @test = () -->
        n *Integer = 0
        reader = (x Integer) -> { x + 1 }
        reader(*n)
        return result: n
      end @test
    `)).toThrow();
  });

  it('legacy &n cell-handoff against *Type param → compile error', () => {
    expect(() => compileSource(`
      @test = () -->
        n *Integer = 0
        bump! = (x *Integer) -> { x <- x + 1 }
        bump!(&n)
        return result: n
      end @test
    `)).toThrow(/use '\*n'/);
  });
});
