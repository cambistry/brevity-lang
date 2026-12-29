import { compileTree } from '../helpers.js';

describe('a name no path of a forwarded reply returns', () => {
  it('is refused as one a plain function doesn\'t return', () => {
    expect(() => compileTree(`
      Counter = (n Integer) -> *{
        @get = () -> value: n
      }
      tp = (c Counter) -> { return ...c.get() }
      @r = {
        :nope Integer = tp(Counter(10))
        return nope
      }
    `)).toThrow("Cannot destructure 'nope' from 'tp()' — it returns no named 'nope'");
  });
});

// A receiver of a union of classes, or of a class or null, is checked against each class.
describe('a call on a receiver of a union of classes, or of a class or null', () => {
  const classes = `
      Box = () -> *{
        @who = { return "box" }
        @[key Text] = { return key }
      }
      Bin = () -> *{
        @who = { return "bin" }
      }
  `;

  it('discarding what it gives back is an error, as on one class', () => {
    expect(() => compileTree(`${classes}
      f = (b Box | Bin) -> {
        b.who()
        return 1
      }
      @go = { return f(Box()) }
    `)).toThrow("The value of '.who()' is discarded in 'f'");
    expect(() => compileTree(`${classes}
      f = (b Box | null) -> {
        if (b == null) { return 0 }
        b.who()
        return 1
      }
      @go = { return f(Box()) }
    `)).toThrow("The value of '.who()' is discarded in 'f'");
  });

  it('an entry read where one of its classes has no entries is an error', () => {
    expect(() => compileTree(`${classes}
      f = (b Box | Bin) -> {
        v Text = b["k"]
        return v
      }
      @go = { return f(Box()) }
    `)).toThrow("'b[…]': 'Bin' has no '@[…]'");
  });

  it("a type reached through a union of classes is an error: no one class's", () => {
    expect(() => compileTree(`
      Box = () -> *{
        term T(a: Integer)
      }
      Bin = () -> *{
        term T(a: Integer)
      }
      f = (b Box | Bin) -> {
        x = b::T(a: 1)
        return x.a
      }
      @go = { return f(Box()) }
    `)).toThrow("Can't tell the class of 'b' in 'b::T'");
  });
});
