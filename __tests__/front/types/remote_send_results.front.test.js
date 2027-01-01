import { compileTree } from '../helpers.js';

const WIDGET = {
  public: {
    'poke!': ['=f', { re: ':*', writes: true }],
    'ping!': ['=f', { re: [], writes: true }],
  },
};

const remotes = [{ path: 'Widget', service: WIDGET }];

describe('remote send results', () => {
  it('a send whose reply holds nothing can\'t be bound', () => {
    expect(() => compileTree(`
      use Widget
      @go! = {
        w = Widget.ping!()
        w.ping!()
      }
    `, { remotes })).toThrow("Cannot use the result of 'Widget.ping!()' — it is declared as silent (return .).");
  });

  it('an `if` ending a writer with a type of its own is its value', () => {
    expect(() => compileTree(`
      use Widget
      start! = (n Integer) : Integer -> {
        if n == 1 { Widget.ping!() } else { 0 }
      }
      @go! = (n Integer) -> { start!(n) }
    `, { remotes })).toThrow("Cannot use the result of 'Widget.ping!()' — it is declared as silent (return .).");
  });

  it('a send ending a branch of an `if` that is bound is its value', () => {
    expect(() => compileTree(`
      use Widget
      @go! = (n Integer) -> {
        v = if n == 1 { Widget.ping!() } else { 0 }
        m Integer = n + 1
      }
    `, { remotes })).toThrow("Cannot use the result of 'Widget.ping!()' — it is declared as silent (return .).");
  });
});
