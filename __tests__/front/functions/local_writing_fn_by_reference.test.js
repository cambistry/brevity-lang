import { compileTree } from '../helpers.js';

describe("a body's writing local function, given to a reading param", () => {
  it('is refused', () => {
    expect(() => compileTree(`
      c *Integer = 0
      look = (f () -> (Integer)) : Integer -> f()
      @go! = () : Integer -> {
        g! = () -> {
          c <- 7
          return 7
        }
        return look(&g!)
      }
    `)).toThrow(/'look' takes a read-only function here, but '&g!' writes/);
  });
});
