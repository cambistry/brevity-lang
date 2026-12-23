import { compileTree } from '../helpers.js';

describe('use in inner scopes — visibility', () => {
  it('a nested actor\'s `use` is unknown outside it', () => {
    expect(() => compileTree(`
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

  it('a `use` in one branch is unknown in the other', () => {
    expect(() => compileTree(`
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
    expect(() => compileTree(`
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
    expect(() => compileTree(`
      @a = {
        use svc = "./svc" as { n () -> (Integer) }
        svc Integer = 1
        return svc
      }
    `)).toThrow(`'svc' is bound by 'use svc = "./svc" as { n () -> (Integer) }' in this scope, so it can't be bound or assigned again here`);
  });

  it('a param of the same name', () => {
    expect(() => compileTree(`
      @a = (svc Integer) -> {
        use svc = "./svc" as { n () -> (Integer) }
        return 1
      }
    `)).toThrow(`'svc' is bound by 'use svc = "./svc" as { n () -> (Integer) }' in this scope, so it can't be bound or assigned again here`);
  });

  it('assigning to a `use` name', () => {
    expect(() => compileTree(`
      @a = {
        use svc = "./svc" as { n () -> (Integer) }
        svc <- 5
        return 1
      }
    `)).toThrow(`'svc' is bound by 'use svc = "./svc" as { n () -> (Integer) }' in this scope, so it can't be bound or assigned again here`);
  });
});
