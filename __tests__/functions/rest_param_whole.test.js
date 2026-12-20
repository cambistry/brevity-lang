import { expectBehavior } from '../helpers.js';

// A rest param read as a value is its args' tuple, tagged as they came: replied whole, bound,
// beside another value, in a named field, or passed on as one arg.
describe('a rest param read whole', () => {
  const script = `
    @whole = (...xs) -> { return xs }
    @bound = (...xs) -> {
      v = xs
      return v
    }
    @withOther = (...xs) -> { return xs, 1 }
    @namedField = (...xs) -> { return k: xs }
    @parens = (...xs) -> { return (xs) }
    on *Boolean = true
    @guard = (...xs) -> {
      if on { return xs }
      return 0
    }
    allOf = (...ys) -> { return ys }
    @viaFn = (x Integer) -> { return allOf(x, "y") }
    @viaFnWithOther = (x Integer) -> { return allOf(x, "y"), 1 }
    @viaFnNamed = { return allOf(1, k: "y") }
    firstOf = (...ys) -> { return ys[0] }
    @passed = (...xs) -> { return firstOf(xs) }
    Bx = () -> *{
      @all = (...ys) -> { return ys }
    }
    @viaClass = { return Bx().all(1, "z") }
  `;

  it('replied whole', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { whole: [5, 'x'] }, ty: ['Integer', 'Text'], fr: 'c' } },
      { output: { id: '1', re: [5, 'x'], ty: ['Integer', 'Text'], to: 'c' } },
    );
  });

  it('bound, then replied', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { bound: [5, 'x'] }, ty: ['Integer', 'Text'], fr: 'c' } },
      { output: { id: '1', re: [5, 'x'], ty: ['Integer', 'Text'], to: 'c' } },
    );
  });

  it('beside another value, one value of the reply', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { withOther: [5, 'x'] }, ty: ['Integer', 'Text'], fr: 'c' } },
      { output: { id: '1', re: [[5, 'x'], 1], ty: [['Integer', 'Text'], 'Integer'], to: 'c' } },
    );
  });

  it('in a named field', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { namedField: [5, 'x'] }, ty: ['Integer', 'Text'], fr: 'c' } },
      { output: { id: '1', re: { k: [5, 'x'] }, ty: { k: ['Integer', 'Text'] }, to: 'c' } },
    );
  });

  it('in parens', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { parens: [5, 'x'] }, ty: ['Integer', 'Text'], fr: 'c' } },
      { output: { id: '1', re: [5, 'x'], ty: ['Integer', 'Text'], to: 'c' } },
    );
  });

  it('from a guard', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { guard: [5, 'x'] }, ty: ['Integer', 'Text'], fr: 'c' } },
      { output: { id: '1', re: [5, 'x'], ty: ['Integer', 'Text'], to: 'c' } },
    );
  });

  it("a private function's, its call replied", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { viaFn: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: [5, 'y'], ty: ['Integer', 'Text'], to: 'c' } },
    );
  });

  it("a private function's, its call beside another value", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { viaFnWithOther: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: [[5, 'y'], 1], ty: [['Integer', 'Text'], 'Integer'], to: 'c' } },
    );
  });

  it("a class's function's, its call replied", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaClass', fr: 'c' } },
      { output: { id: '1', re: [1, 'z'], ty: ['Integer', 'Text'], to: 'c' } },
    );
  });

  it('passed whole to another function, one arg', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { passed: [5, 'x'] }, ty: ['Integer', 'Text'], fr: 'c' } },
      { output: { id: '1', re: [5, 'x'], ty: ['Integer', 'Text'], to: 'c' } },
    );
  });

  it('a function\'s rest takes named args too', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaFnNamed', fr: 'c' } },
      { output: { id: '1', re: [1, { k: 'y' }], ty: ['Integer', { k: 'Text' }], to: 'c' } },
    );
  });
});
