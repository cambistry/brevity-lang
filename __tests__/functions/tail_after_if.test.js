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
