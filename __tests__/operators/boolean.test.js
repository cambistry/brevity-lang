import { expectBehavior } from '../helpers.js';

// `and`, `or`, `not` on Booleans, short-circuiting. Loosest of all operators but `|>`:
// `not a == b` is `not (a == b)`, and `and` binds tighter than `or`.
describe('and, or, not', () => {
  const script = `
    n *Integer = 0
    bump! = {
      n <- n + 1
      return true
    }

    @both = (a Boolean, b Boolean) -> { return a and b }
    @either = (a Boolean, b Boolean) -> { return a or b }
    @neg = (a Boolean) -> { return not a }
    @mixed = (a Boolean, b Boolean, c Boolean) -> { return a or b and c }
    @notEquals = (k Integer) -> { return not k == 1 }
    @inRange = (k Integer) -> {
      if k > 0 and k < 10 { return true }
      return false
    }
    @short! = (a Boolean) -> {
      x Boolean = a and bump!()
      y Boolean = not a or bump!()
      return n
    }
    @lastHasA = (xs List[Text]) -> { return not List.empty?(xs) and Text.contains(List.last(xs) as Text, "a") }
    @noneOrFirstHasA = (xs List[Text]) -> { return List.empty?(xs) or Text.contains(List.first(xs) as Text, "a") }
  `;

  it('and', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { both: [true, true] }, ty: ['Boolean', 'Boolean'], fr: 'c' } },
      { output: { id: '1', re: true, ty: 'Boolean', to: 'c' } },
      { input: { id: '2', op: { both: [true, false] }, ty: ['Boolean', 'Boolean'], fr: 'c' } },
      { output: { id: '2', re: false, ty: 'Boolean', to: 'c' } },
    );
  });

  it('or', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { either: [false, true] }, ty: ['Boolean', 'Boolean'], fr: 'c' } },
      { output: { id: '1', re: true, ty: 'Boolean', to: 'c' } },
      { input: { id: '2', op: { either: [false, false] }, ty: ['Boolean', 'Boolean'], fr: 'c' } },
      { output: { id: '2', re: false, ty: 'Boolean', to: 'c' } },
    );
  });

  it('not', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { neg: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '1', re: false, ty: 'Boolean', to: 'c' } },
    );
  });

  it('and binds tighter than or', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { mixed: [true, false, false] }, ty: ['Boolean', 'Boolean', 'Boolean'], fr: 'c' } },
      { output: { id: '1', re: true, ty: 'Boolean', to: 'c' } },
      { input: { id: '2', op: { mixed: [false, true, false] }, ty: ['Boolean', 'Boolean', 'Boolean'], fr: 'c' } },
      { output: { id: '2', re: false, ty: 'Boolean', to: 'c' } },
    );
  });

  it('not is looser than a comparison', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { notEquals: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: false, ty: 'Boolean', to: 'c' } },
      { input: { id: '2', op: { notEquals: 2 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: true, ty: 'Boolean', to: 'c' } },
    );
  });

  it('in an if condition', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { inRange: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: true, ty: 'Boolean', to: 'c' } },
      { input: { id: '2', op: { inRange: 12 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: false, ty: 'Boolean', to: 'c' } },
    );
  });

  it('the right operand runs only when the left doesn\'t settle it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'short!': false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '1', re: 0, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { 'short!': true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '2', re: 2, ty: 'Integer', to: 'c' } },
    );
  });

  it('an `as` in the right operand is read only when the right operand runs', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { lastHasA: [] }, ty: ['=t', 'List'], fr: 'c' } },
      { output: { id: '1', re: false, ty: 'Boolean', to: 'c' } },
      { input: { id: '2', op: { lastHasA: 'xa' }, ty: ['=t', 'List', 'Text'], fr: 'c' } },
      { output: { id: '2', re: true, ty: 'Boolean', to: 'c' } },
      { input: { id: '3', op: { noneOrFirstHasA: [] }, ty: ['=t', 'List'], fr: 'c' } },
      { output: { id: '3', re: true, ty: 'Boolean', to: 'c' } },
      { input: { id: '4', op: { noneOrFirstHasA: 'xb' }, ty: ['=t', 'List', 'Text'], fr: 'c' } },
      { output: { id: '4', re: false, ty: 'Boolean', to: 'c' } },
    );
  });
});

// A prefix `!` negates, as `not` does, binding to its operand alone: `!a == b` is
// `(!a) == b`. A `!` ending a name (`bump!`) is the name's.
describe('a prefix !', () => {
  const script = `
    n *Integer = 0
    bump! = {
      n <- n + 1
      return true
    }

    @neg = (a Boolean) -> { return !a }
    @twice = (a Boolean) -> { return !!a }
    @binds = (a Boolean, b Boolean) -> { return !a == b }
    @grouped = (k Integer) -> { return !(k > 1) and true }
    @branch = (a Boolean) -> {
      if (!a) { return 1 }
      return 2
    }
    @guard = (t Text?) -> {
      if (!t) { return 0 }
      return Text.size(t)
    }
    @short! = (a Boolean) -> {
      x Boolean = !a and bump!()
      return n
    }
  `;

  it('negates its operand', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { neg: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '1', re: false, ty: 'Boolean', to: 'c' } },
      { input: { id: '2', op: { twice: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '2', re: true, ty: 'Boolean', to: 'c' } },
    );
  });

  it('binds to its operand alone, and to a group', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { binds: [true, false] }, ty: ['Boolean', 'Boolean'], fr: 'c' } },
      { output: { id: '1', re: true, ty: 'Boolean', to: 'c' } },
      { input: { id: '2', op: { grouped: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: false, ty: 'Boolean', to: 'c' } },
    );
  });

  it('in an if, and as a null guard\'s early exit', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { branch: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { guard: null }, ty: 'null', fr: 'c' } },
      { output: { id: '2', re: 0, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: { guard: 'abc' }, ty: 'Text', fr: 'c' } },
      { output: { id: '3', re: 3, ty: 'Integer', to: 'c' } },
    );
  });

  it('short-circuits beside a writer named with !', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'short!': true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '1', re: 0, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { 'short!': false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '2', re: 1, ty: 'Integer', to: 'c' } },
    );
  });
});
