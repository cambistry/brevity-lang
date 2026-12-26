import { compileTree } from '../helpers.js';

// A cell the function declares is written only while the function runs, so a
// subscription to it has nothing to wait for: it's refused.
describe('subscribe — a cell the function declares', () => {
  it('a subscription to it is refused', () => {
    expect(() => compileTree(`
      @f = {
        n *Integer = 0
        seen *Integer = 0
        sub n, (v Integer) -> { seen <- v }
        n <- 5
        return seen
      }
    `)).toThrow("Cannot subscribe to 'n', a cell '@f' declares: each write to it happens while '@f' runs, so act on the value where it's written");
  });

  it('so is one to a pointer it declares', () => {
    expect(() => compileTree(`
      T = (x Integer) -> *{ @a = () -> x }
      @f = {
        c = *T(1)
        sub *c, (p T) -> { x = 1 }
        return 1
      }
    `)).toThrow("Cannot subscribe to 'c', a cell '@f' declares: each write to it happens while '@f' runs, so act on the value where it's written");
  });

  it('and one from a lambda in the function', () => {
    expect(() => compileTree(`
      @f = {
        n *Integer = 0
        w = { sub n, (v Integer) -> { x = v } }
        return 1
      }
    `)).toThrow("Cannot subscribe to 'n', a cell '@f' declares: each write to it happens while '@f' runs, so act on the value where it's written");
  });
});
