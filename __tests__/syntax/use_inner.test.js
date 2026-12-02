import { compileSource, expectBehavior } from '../helpers.js';
import { extract } from '../../index.js';

// ═══════════════════════════════════════════════════════════════════════════════
// `use` in inner scopes, lexically bound
//
// A `use` may be written in any scope: a nested actor, a class body, a function
// body, a branch, a loop. Its entry is the file's, hoisted into the manifest and
// granted at load whether or not that code runs; one source is one entry and
// one address. Its binding is the scope's: the name is visible there (above the
// line too, as a top-level `use` is) and in scopes inside it, shadows an outer
// binding of the name, and is unknown anywhere else.
// See notes/use-di-2026-11-17.md and notes/use-as-binding-2026-11-18.md.
// ═══════════════════════════════════════════════════════════════════════════════

const script = `
  @early = {
    x Integer = Svc.n()
    use Svc = "./svc" as { n () -> (Integer) }
    return x
  }

  @branch = (c Boolean) -> {
    if c {
      use B = "./b" as { n () -> (Integer) }
      x Integer = B.n()
      return x
    }
    return 0
  }

  @loop = {
    x *Integer = 0
    repeat while x < 2 {
      use L = "./l" as { n () -> (Integer) }
      y Integer = L.n()
      x <- x + y
    }
    return x
  }

  @shadowLocal = {
    svc Integer = 5
    if true {
      use svc = "./svc" as { n () -> (Integer) }
      x Integer = svc.n()
      return x
    }
    return svc
  }

  @shadowUse = {
    use P = "./p" as { n () -> (Integer) }
    a Integer = P.n()
    if true {
      use P = "./q" as { n () -> (Integer) }
      b Integer = P.n()
      return a + b
    }
    return a
  }

  C = *(k Integer) -> {
    use M = "./m" as { n () -> (Integer) }
    @get = {
      x Integer = M.n()
      return x + k
    }
  }

  @viaClass = {
    c = C(10)
    x Integer = c.get()
    return x
  }

  inner = actor {
    use Nn = "./n" as { n () -> (Integer) }
    @get = {
      x Integer = Nn.n()
      return x
    }
  }

  @viaInner = {
    x Integer = inner.get()
    return x
  }
`;

describe('use in inner scopes — calls reach the dependency', () => {
  it('in a function body, from above the line that declares it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'early', from: 'c' } },
      { output: { id: '1', op: 'n', to: './svc', from: ':early' } },
      { input: { id: '1', re: [7], ty: ['Integer'], from: './svc' } },
      { output: { id: '1', re: [7], ty: ['Integer'], to: 'c' } },
    );
  });

  it('in a branch', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'branch'], ty: [['Boolean']], from: 'c' } },
      { output: { id: '1', op: 'n', to: './b', from: ':branch:@0' } },
      { input: { id: '1', re: [3], ty: ['Integer'], from: './b' } },
      { output: { id: '1', re: [3], ty: ['Integer'], to: 'c' } },
    );
  });

  it('in a loop body, each time round', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'loop', from: 'c' } },
      { output: { id: '1', op: 'n', to: './l', from: ':loop' } },
      { input: { id: '1', re: [1], ty: ['Integer'], from: './l' } },
      { output: { id: '2', op: 'n', to: './l', from: ':loop' } },
      { input: { id: '2', re: [1], ty: ['Integer'], from: './l' } },
      { output: { id: '1', re: [2], ty: ['Integer'], to: 'c' } },
    );
  });

  it('shadowing an outer local, it is still the dependency', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'shadowLocal', from: 'c' } },
      { output: { id: '1', op: 'n', to: './svc', from: ':shadowLocal:@0' } },
      { input: { id: '1', re: [9], ty: ['Integer'], from: './svc' } },
      { output: { id: '1', re: [9], ty: ['Integer'], to: 'c' } },
    );
  });

  it('shadowing an outer `use` of another source, each scope reaches its own', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'shadowUse', from: 'c' } },
      { output: { id: '1', op: 'n', to: './p', from: ':shadowUse' } },
      { input: { id: '1', re: [1], ty: ['Integer'], from: './p' } },
      { output: { id: '2', op: 'n', to: './q', from: ':shadowUse:@0' } },
      { input: { id: '2', re: [2], ty: ['Integer'], from: './q' } },
      { output: { id: '1', re: [3], ty: ['Integer'], to: 'c' } },
    );
  });

  it('in a class body, from its methods', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaClass', from: 'c' } },
      // The class's call is relayed by the file actor, under an id of its own.
      { output: expect.objectContaining({ op: 'n', to: './m' }) },
    );
  });

  it('in a nested actor, from its handlers', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaInner', from: 'c' } },
      // Relayed by the file actor, as a class's call is.
      { output: expect.objectContaining({ op: 'n', to: './n' }) },
    );
  });
});

describe('use in inner scopes — the manifest', () => {
  it('a `use` in a branch that never runs is still an entry', () => {
    expect(extract(`
      @a = (c Boolean) -> {
        if false {
          use Never = "./never"
        }
        return 1
      }
    `).ast.dependencies.map(d => d.path)).toEqual(['./never']);
  });

  it('the same source at top level and inside is one entry', () => {
    const src = `
      use Shared = "./shared" as { n () -> (Integer) }
      @a = {
        use S2 = "./shared"
        x Integer = S2.n()
        return x
      }
    `;
    expect(extract(src).ast.dependencies.map(d => [d.name, d.path])).toEqual([['Shared', './shared']]);
  });

  it('…and one address', async () => {
    await expectBehavior(`
      use Shared = "./shared" as { n () -> (Integer) }
      @a = {
        use S2 = "./shared"
        x Integer = S2.n()
        y Integer = Shared.n()
        return x + y
      }
    `,
      { input: { id: '1', op: 'a', from: 'c' } },
      { output: { id: '1', op: 'n', to: './shared', from: ':a' } },
      { input: { id: '1', re: [1], ty: ['Integer'], from: './shared' } },
      { output: { id: '2', op: 'n', to: './shared', from: ':a' } },
    );
  });

  it('an inner typed value shares the top-level entry for its key', () => {
    const src = `
      use limit Integer = limit
      @a = {
        use n Integer = limit
        return n + 1
      }
    `;
    expect(extract(src).ast.dependencies).toEqual([expect.objectContaining({ type: 'FileParam', name: 'limit', paramTypeEnc: 'Integer' })]);
  });

  it('an inner typed value of a different type is an error', () => {
    expect(() => extract(`
      use limit Integer = limit
      @a = {
        use n Text = limit
        return n
      }
    `))
      .toThrow("'use n Text = limit': 'limit' is a value of type 'Integer' elsewhere in this file — one value has one type");
  });
});

describe('use in inner scopes — visibility', () => {
  it('a nested actor\'s `use` is unknown outside it', () => {
    expect(() => compileSource(`
      inner = actor {
        use Nn = "./n" as { n () -> (Integer) }
        @get = () -> 1
      }
      @outside = {
        x Integer = Nn.n()
        return x
      }
    `)).toThrow(`'Nn' is unknown here — 'use Nn = "./n" as { n () -> (Integer) }' binds it only in the scope where it's written`);
  });

  it('a nested scope sees an outer scope\'s `use`', () => {
    expect(() => compileSource(`
      @a = (c Boolean) -> {
        use Svc = "./svc" as { n () -> (Integer) }
        if c {
          x Integer = Svc.n()
          return x
        }
        return 0
      }
    `)).not.toThrow();
  });

  it('a `use` in one branch is unknown in the other', () => {
    expect(() => compileSource(`
      @a = (c Boolean) -> {
        if c {
          use B = "./b" as { n () -> (Integer) }
          x Integer = B.n()
          return x
        } else {
          y Integer = B.n()
          return y
        }
      }
    `)).toThrow(`'B' is unknown here — 'use B = "./b" as { n () -> (Integer) }' binds it only in the scope where it's written`);
  });

  it('…and after the conditional', () => {
    expect(() => compileSource(`
      @a = (c Boolean) -> {
        if c {
          use B = "./b" as { n () -> (Integer) }
          x Integer = B.n()
        }
        y Integer = B.n()
        return y
      }
    `)).toThrow(`'B' is unknown here — 'use B = "./b" as { n () -> (Integer) }' binds it only in the scope where it's written`);
  });
});

describe('use in inner scopes — errors', () => {
  it('a local of the same name in the same scope', () => {
    expect(() => compileSource(`
      @a = {
        use svc = "./svc" as { n () -> (Integer) }
        svc Integer = 1
        return svc
      }
    `)).toThrow(`'svc' is bound by 'use svc = "./svc" as { n () -> (Integer) }' in this scope, so it can't be bound or assigned again here`);
  });

  it('a param of the same name', () => {
    expect(() => compileSource(`
      @a = (svc Integer) -> {
        use svc = "./svc" as { n () -> (Integer) }
        return 1
      }
    `)).toThrow(`'svc' is bound by 'use svc = "./svc" as { n () -> (Integer) }' in this scope, so it can't be bound or assigned again here`);
  });

  it('assigning to a `use` name', () => {
    expect(() => compileSource(`
      @a = {
        use svc = "./svc" as { n () -> (Integer) }
        svc <- 5
        return 1
      }
    `)).toThrow(`'svc' is bound by 'use svc = "./svc" as { n () -> (Integer) }' in this scope, so it can't be bound or assigned again here`);
  });
});
