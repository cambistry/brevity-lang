import { expectBehavior } from '../helpers.js';

// A body's last line is its value, as `return` of it is, when it's a call and an `if` statement
// comes before it: the `if` isn't the value. A typed `!` function's alike.
describe('a call as a body\'s last line, after an if statement', () => {
  const script = `
    n *Integer = 0
    joined = (s Text) : Text -> {
      if s == "" { return "" }
      List.join([s, s], ", ")
    }
    settle! = (s Text) : Text -> {
      n <- n + 1
      if s == "" { return "" }
      kept *List[Text] = []
      i *Integer = 0
      repeat while i < 2 {
        kept <- List.append(kept, s)
        i <- i + 1
      }
      List.join(kept, ", ")
    }
    @joined = (s Text) -> { r Text = joined(s); return r }
    @settle! = (s Text) -> {
      left Text = if (s != "") settle!(s) else "none"
      return left
    }
  `;

  it('replies the call\'s value, or the early return\'s', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['x'], 'joined'], ty: [['Text']], from: 'c' } },
      { output: { id: '1', re: ['x, x'], ty: ['Text'], to: 'c' } },
      { input: { id: '2', op: [[''], 'joined'], ty: [['Text']], from: 'c' } },
      { output: { id: '2', re: [''], ty: ['Text'], to: 'c' } },
    );
  });

  it('a typed writer\'s, its caller going on', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['y'], 'settle!'], ty: [['Text']], from: 'c' } },
      { output: { id: '1', re: ['y, y'], ty: ['Text'], to: 'c' } },
      { input: { id: '2', op: [[''], 'settle!'], ty: [['Text']], from: 'c' } },
      { output: { id: '2', re: ['none'], ty: ['Text'], to: 'c' } },
    );
  });
});

// Only a body's last line is its value (notes/what-a-bind-evaluates-to-2026-12-06.md): every
// `if` before it is a statement, however many there are, and whatever the last line is.
describe('a value last, after if statements', () => {
  const script = `
    total *Integer = 0
    pick = (k Integer) : Integer -> {
      if k < 0 { return 0 }
      if k > 100 { return 100 }
      k * 2
    }
    note! = (k Integer) : Integer -> {
      if k > 0 { total <- total + k }
      total + 1
    }
    fact = (k Integer) : Integer -> {
      if k <= 1 { return 1 }
      k * fact(k - 1)
    }
    @pick = (k Integer) -> { r Integer = pick(k); return r }
    @note! = (k Integer) -> { r Integer = note!(k); return r }
    @fact = (k Integer) -> { r Integer = fact(k); return r }
  `;

  it('two guards, then a value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[5], 'pick'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: [10], ty: ['Integer'], to: 'c' } },
      { input: { id: '2', op: [[-3], 'pick'], ty: [['Integer']], from: 'c' } },
      { output: { id: '2', re: [0], ty: ['Integer'], to: 'c' } },
      { input: { id: '3', op: [[500], 'pick'], ty: [['Integer']], from: 'c' } },
      { output: { id: '3', re: [100], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a guard in a function that calls itself', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[5], 'fact'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: [120], ty: ['Integer'], to: 'c' } },
      { input: { id: '2', op: [[1], 'fact'], ty: [['Integer']], from: 'c' } },
      { output: { id: '2', re: [1], ty: ['Integer'], to: 'c' } },
    );
  });

  it('an `if` statement, then a value that isn\'t a call', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[4], 'note!'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: [5], ty: ['Integer'], to: 'c' } },
    );
  });
});
