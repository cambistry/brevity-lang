import { compileSource } from '../helpers.js';

// A remote send's result is used where its line is a value: bound, returned, or the value of
// an `if` that is. A send whose reply holds nothing has no result to use; one that replies self
// gives its receiver. An `if` standing as a statement has no value, so a send ending one of
// its branches is a statement too.
const WIDGET = {
  public: {
    'poke!': ['=f', { re: ':*', writes: true }],
    'ping!': ['=f', { re: [], writes: true }],
  },
};
const remotes = [{ path: 'Widget', service: WIDGET }];

describe('remote send results', () => {
  it('a send that replies self can be bound', () => {
    expect(() => compileSource(`
      use Widget
      @go! = {
        w = Widget.poke!()
        w.poke!()
      }
    `, { remotes })).not.toThrow();
  });

  it('a send ending a statement `if`\'s branch is a statement, in every branch and a nested `if`', () => {
    expect(() => compileSource(`
      use Widget
      @go! = (n Integer) -> {
        if n == 1 { Widget.ping!() }
        else if n == 2 {
          if n > 0 { Widget.ping!() }
        }
        else { Widget.ping!() }
        m Integer = n + 1
      }
    `, { remotes })).not.toThrow();
  });

  it('an `if` ending a writer, or a silent function, is a statement: it returns self or nothing', () => {
    expect(() => compileSource(`
      use Widget
      start! = (n Integer) -> {
        if n == 1 {
          Widget.ping!()
          Widget.ping!()
        } else { Widget.ping!() }
      }
      @go! = (n Integer) -> { start!(n) }
      @note. = (n Integer) -> {
        if n == 1 { Widget.ping!() } else { Widget.ping!() }
      }
    `, { remotes })).not.toThrow();
  });
});
