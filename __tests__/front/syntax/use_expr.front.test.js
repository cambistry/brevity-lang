import { compileTree } from '../helpers.js';

describe('use("…") — scope', () => {
  const remotes = [{ path: 'HTML', service: { public: { div: ['=f', { re: 'Integer', writes: false }] } } }];

  it('a destructure binds in its function only', () => {
    expect(() => compileTree(`
      @a = {
        :div = use("HTML")
        x Integer = div()
        return x
      }
      @b = {
        x Integer = div()
        return x
      }
    `, { remotes })).toThrow(`'div' is unknown here — ':div = use("HTML")' binds it only in the scope where it's written`);
  });

  it('so does a destructure of a `use` statement\'s dependency', () => {
    expect(() => compileTree(`
      use HTML
      @a = {
        :div = HTML
        x Integer = div()
        return x
      }
      @b = {
        x Integer = div()
        return x
      }
    `, { remotes })).toThrow(`'div' is unknown here — ':div = HTML' binds it only in the scope where it's written`);
  });

  it('and an alias', () => {
    expect(() => compileTree(`
      @a = {
        h = use("HTML")
        x Integer = h.div()
        return x
      }
      @b = {
        x Integer = h.div()
        return x
      }
    `, { remotes })).toThrow(`'h' is unknown here — 'h = use("HTML")' binds it only in the scope where it's written`);
  });
});

describe('use("…") — the claimed interface', () => {
  it('calls are checked against it', () => {
    expect(() => compileTree(`
      @a = {
        s = use("./svc") as { n () -> (Integer) }
        x Integer = s.m()
        return x
      }
    `)).toThrow(`'use("./svc")' has no function 'm'. Available: n`);
  });

  it('with no claim and no document, the source has no type', () => {
    expect(() => compileTree(`
      @a = {
        s = use("./svc")
        x Integer = s.n()
        return x
      }
    `)).toThrow(`'use("./svc")' has no type — claim one with 'as { … }', or supply its document via options.remotes`);
  });
});
