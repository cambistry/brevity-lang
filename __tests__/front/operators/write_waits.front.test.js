import { compileTree } from '../helpers.js';

describe('a write in parens is a value', () => {
  it('on a line of its own, not a body\'s last, nothing uses it', () => {
    expect(() => compileTree(`
      c *Integer = 0
      @f! = (n Integer) -> {
        (c <- n)
        c <- 1
      }
    `)).toThrow("'(c <- …)' is a value, and nothing uses it: write 'c <- …' to send the write, or 'c <-- …' to wait for it");
  });

  it('as the last line of a writer that returns self, it is discarded', () => {
    expect(() => compileTree(`
      c *Integer = 0
      @f! = (n Integer) -> {
        m Integer = n
        (c <- m)
      }
    `)).toThrow("'@f!' returns self, so a final value is discarded: declare its type, '(…) : T', to return it");
  });

  it('a silent call\'s value can\'t be written', () => {
    expect(() => compileTree(`
      c *Integer = 0
      n = () -> 1
      @f! = { c <- n()... }
    `)).toThrow();
  });
});
