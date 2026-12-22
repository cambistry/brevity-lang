import { expectBehavior } from '../helpers.js';

// A function value passed into an instance keeps its spelling: the file's lambda in `r` is
// `#<:r:@0>` there, in the instance's instance and back out of the file; an instance's own is at
// its root path, so a same-named arm of the instance's doesn't take a call meant for the file's
// (notes/addresses-are-rooted-at-the-file-2026-12-19.md).
describe('a function value passed into an instance', () => {
  const script = `
    Inner = () -> *{
      @call = (f () -> (Integer)) -> { return f() }
      @hand = (f () -> (Integer)) -> { return f }
    }
    term Held(fn: () -> (Integer))
    Box = (g () -> (Integer)) -> *{
      inner = Inner()
      kept *Held = Held(fn: () -> 0)
      @call = (f () -> (Integer)) -> { return f() }
      @deep = (f () -> (Integer)) -> { return inner.call(f) }
      @back = (f () -> (Integer)) -> { return inner.hand(f) }
      @field = (p Held) -> { return p.fn() }
      @keep! = (f () -> (Integer)) -> { kept <- Held(fn: f) }
      @run = { return kept.fn() }
      @made = { return g() }
      @fact = (n Integer) -> {
        f = (k Integer) : Integer -> if (k > 1) k * f(k - 1) else 1
        return f(n)
      }
      @r = (f () -> (Integer)) -> {
        own = () -> 100
        return f() + 0 * own()
      }
    }
    @called = {
      b = Box(() -> 0)
      return b.call(() -> 1)
    }
    @deep = {
      b = Box(() -> 0)
      return b.deep(() -> 2)
    }
    @made = {
      b = Box(() -> 3)
      return b.made()
    }
    @field = {
      b = Box(() -> 0)
      return b.field(Held(fn: () -> 4))
    }
    @kept = {
      b = Box(() -> 0)
      b.keep!(() -> 5)
      return b.run()
    }
    @r = {
      b = Box(() -> 0)
      return b.r(() -> 6)
    }
    @back = {
      b = Box(() -> 0)
      return b.back(() -> 7)
    }
    @fact = {
      b = Box(() -> 0)
      return b.fact(4)
    }
  `;

  it("called there, two levels deep, as a construction's arg, a field of a value, kept; beside a same-named arm", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'called', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'deep', fr: 'c' } },
      { output: { id: '2', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'made', fr: 'c' } },
      { output: { id: '3', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'field', fr: 'c' } },
      { output: { id: '4', re: 4, ty: 'Integer', to: 'c' } },
      { input: { id: '5', op: 'kept', fr: 'c' } },
      { output: { id: '5', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '6', op: 'r', fr: 'c' } },
      { output: { id: '6', re: 6, ty: 'Integer', to: 'c' } },
    );
  });

  it('an instance\'s own recursive local function calls itself at its root path', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'fact', fr: 'c' } },
      { output: { id: '1', re: 24, ty: 'Integer', to: 'c' } },
    );
  });

  it('passed two levels in and replied back out of the file, it is as the file wrote it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'back', fr: 'c' } },
      { output: { id: '1', re: '#<:back:@1>', ty: ['%f', { re: ['Integer'], writes: false }], to: 'c' } },
    );
  });
});
