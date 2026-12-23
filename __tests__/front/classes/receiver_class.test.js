import { compileTree } from '../helpers.js';

describe('a name no path of a forwarded reply returns', () => {
  it('is refused as one a plain function doesn\'t return', () => {
    expect(() => compileTree(`
      Counter = (n Integer) -> *{
        @get = () -> value: n
      }
      tp = (c Counter) -> { return c.get() }
      @r = {
        :nope Integer = tp(Counter(10))
        return nope
      }
    `)).toThrow("Cannot destructure 'nope' from 'tp()' — it returns no named 'nope'");
  });
});
