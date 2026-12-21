import { compileSource, expectBehavior } from '../helpers.js';

// A body's function that writes (`g!`, `g.`) passes by reference as a lambda that writes does: a
// `=>` param takes it, and a `->` param, which reads, doesn't.
describe("a body's writing local function, passed by reference", () => {
  const script = `
    c *Integer = 0
    run! = (f () => (Integer)) : Integer -> { return f() }
    fire! = (f () => ()) -> { f() }
    @bang! = () : Integer -> {
      g! = () -> {
        c <- 7
        return 7
      }
      return run!(&g!)
    }
    @quiet! = () : Integer -> {
      g. = () -> { c <- 3 }
      fire!(&g.)
      return 1
    }
    @c = { return c }
  `;

  it('runs where it is given, its writes the actor\'s', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bang!', fr: 'c' } },
      { output: { id: '1', re: 7, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'c', fr: 'c' } },
      { output: { id: '2', re: 7, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'quiet!', fr: 'c' } },
      { output: { id: '3', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'c', fr: 'c' } },
      { output: { id: '4', re: 3, ty: 'Integer', to: 'c' } });
  });
});

describe("a body's writing local function, given to a reading param", () => {
  it('is refused', () => {
    expect(() => compileSource(`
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
