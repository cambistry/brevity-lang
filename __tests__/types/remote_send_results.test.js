import { compileSource } from '../helpers.js';

// A remote send's result is used where its line is a value: bound, returned, or the value of
// an `if` that is. A send whose reply holds nothing has no result to use; one that replies self
// gives its receiver. An `if` standing as a statement has no value, so a send ending one of
// its branches is a statement too.
const WIDGET = {
  public: {
    'poke!': [{ re: [':*'], writes: true }],
    'ping!': [{ re: [], writes: true }],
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

  it('a send whose reply holds nothing can\'t be bound', () => {
    expect(() => compileSource(`
      use Widget
      @go! = {
        w = Widget.ping!()
        w.ping!()
      }
    `, { remotes })).toThrow("Cannot use the result of 'Widget.ping!()' — it is declared as silent (return .).");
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

  it('an `if` ending a writer with a type of its own is its value', () => {
    expect(() => compileSource(`
      use Widget
      start! = (n Integer) : Integer -> {
        if n == 1 { Widget.ping!() } else { 0 }
      }
      @go! = (n Integer) -> { start!(n) }
    `, { remotes })).toThrow("Cannot use the result of 'Widget.ping!()' — it is declared as silent (return .).");
  });

  it('a send ending a branch of an `if` that is bound is its value', () => {
    expect(() => compileSource(`
      use Widget
      @go! = (n Integer) -> {
        v = if n == 1 { Widget.ping!() } else { 0 }
        m Integer = n + 1
      }
    `, { remotes })).toThrow("Cannot use the result of 'Widget.ping!()' — it is declared as silent (return .).");
  });
});
