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
    @viaFnNamed = (x Integer) -> { return allOf(x, k: "y") }
    @viaFnAllNamed = { return allOf(k: "y", j: 2) }
    @viaLambda = (x Integer) -> {
      f = (...ys) -> ys
      return f(x, k: "w")
    }
    @viaFnBound = (x Integer) -> {
      v = allOf(x, "y")
      return v
    }
    @viaFnBoundWithOther = (x Integer) -> {
      v = allOf(x, "y")
      return v, 1
    }
    @viaFnBranchBound = (x Integer) -> {
      if on {
        v = allOf(x, "y")
        return v
      }
      return 0
    }
    @viaLambdaBound = (x Integer) -> {
      f = (...ys) -> ys
      v = f(x, "w")
      return v
    }
    @hs = (...ys) -> { return ys }
    @viaHandlerBound = (x Integer) -> {
      v = @hs(x, "y")
      return v
    }
    firstOf = (...ys) -> { return ys[0] }
    @passed = (...xs) -> { return firstOf(xs) }
    Bx = () -> *{
      @all = (...ys) -> { return ys }
    }
    @viaClass = { return Bx().all(1, "z") }
    @viaClassNamed = { return Bx().all(1, k: "z") }
    @viaClassBound = {
      v = Bx().all(1, "z")
      return v
    }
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

  it("a call's reply bound to a name: a private function's, beside another value, in a branch, a lambda's, a handler's, a class's function's", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { viaFnBound: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: [5, 'y'], ty: ['Integer', 'Text'], to: 'c' } },
      { input: { id: '2', op: { viaFnBoundWithOther: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: [[5, 'y'], 1], ty: [['Integer', 'Text'], 'Integer'], to: 'c' } },
      { input: { id: '3', op: { viaFnBranchBound: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: [5, 'y'], ty: ['Integer', 'Text'], to: 'c' } },
      { input: { id: '4', op: { viaLambdaBound: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '4', re: [5, 'w'], ty: ['Integer', 'Text'], to: 'c' } },
      { input: { id: '5', op: { viaHandlerBound: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '5', re: [5, 'y'], ty: ['Integer', 'Text'], to: 'c' } },
      { input: { id: '6', op: 'viaClassBound', fr: 'c' } },
      { output: { id: '6', re: [1, 'z'], ty: ['Integer', 'Text'], to: 'c' } },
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

  it("a private function's or a lambda's, given named args beside positional ones or only named", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { viaFnNamed: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: [5, { k: 'y' }], ty: ['Integer', { k: 'Text' }], to: 'c' } },
      { input: { id: '2', op: 'viaFnAllNamed', fr: 'c' } },
      { output: { id: '2', re: { j: 2, k: 'y' }, ty: { j: 'Integer', k: 'Text' }, to: 'c' } },
      { input: { id: '3', op: { viaLambda: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: [5, { k: 'w' }], ty: ['Integer', { k: 'Text' }], to: 'c' } },
    );
  });

  it("a class's function's, given a named arg", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaClassNamed', fr: 'c' } },
      { output: { id: '1', re: [1, { k: 'z' }], ty: ['Integer', { k: 'Text' }], to: 'c' } },
    );
  });
});
