import { compileTree } from '../helpers.js';

describe('a destructure\'s name no slot types — compile errors', () => {
  it('a call of a function value of no known reply', () => {
    expect(() => compileTree(`
      run = (h Function) -> {
        a, b = h()
        return a
      }
    `)).toThrow("'a' needs a type: nothing gives its slot one. Write it: 'a T'");
  });

  it('at file level, named as written', () => {
    expect(() => compileTree(`
      h = (x Anything) -> x
      r = h(1)
      a, b = r
      @g = () -> a
    `)).toThrow("'b' needs a type: nothing gives its slot one. Write it: 'b T'");
  });
});

// A name typed once every call is (a destructured item, a `sub` handler's param, an `over`
// lambda's param) is checked where it's bound with a type, as one typed in the body is.
describe('a typed bind of a name typed once calls are — compile errors', () => {
  it('a destructured item', () => {
    expect(() => compileTree(`
      Box = (n Integer) -> *{ @get = () -> result: n }
      @go = {
        b = Box(1)
        :result = b.get()
        t Text = result
        return t
      }
    `)).toThrow("Cannot bind 't Text' to 'result', which is Integer");
  });

  it('a sub handler\'s param, on an instance\'s function', () => {
    expect(() => compileTree(`
      C = () -> *{
        @body *Integer = 0
        @pub = { @body * 2 }
      }
      c = C()
      last *Text = ""
      @watch. = { sub c.pub, (v) -> {
        t Text = v
        last <- t
      } }
    `)).toThrow("Cannot bind 't Text' to 'v', which is Integer");
  });

  it('an over lambda\'s param, of a call\'s List', () => {
    expect(() => compileTree(`
      nums = () -> { return [1, 2] }
      @go = {
        r List[Text] = over(nums()) (x) -> {
          t Text = x
          t
        }
        return r
      }
    `)).toThrow("Cannot bind 't Text' to 'x', which is Integer");
  });
});
