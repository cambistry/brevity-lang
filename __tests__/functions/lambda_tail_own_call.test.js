import { expectBehavior } from '../helpers.js';

// A block lambda whose last line calls the actor's own function gives that call's value, as a
// lambda whose last line is any other value does: in List.map, over and reduce.

describe('a block lambda ending in a call of its actor\'s function', () => {
  const script = `
    tag = (x Text, k Text) -> "#{k}#{x}"
    join = (a Text, b Text) -> "#{a}#{b}"
    @mapped = (k Text) -> {
      xs List[Text] = ["a", "b"]
      r List[Text] = List.map(xs) (x) -> { tag(x, k) }
      return r
    }
    @overed = (k Text) -> {
      xs List[Text] = ["a", "b"]
      r List[Text] = over(xs) (x) -> { tag(x, k) }
      return r
    }
    @reduced = () -> {
      xs List[Text] = ["a", "b"]
      r Text = reduce("", xs) (acc Text, x Text) -> { join(acc, x) }
      return r
    }
  `;

  it('gives List.map, over and reduce its value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['p'], 'mapped'], ty: [['Text']], from: 'c' } },
      { output: { id: '1', re: [['pa', 'pb']], ty: [['%t', 'List', ['Text']]], to: 'c' } },
      { input: { id: '2', op: [['p'], 'overed'], ty: [['Text']], from: 'c' } },
      { output: { id: '2', re: [['pa', 'pb']], ty: [['%t', 'List', ['Text']]], to: 'c' } },
      { input: { id: '3', op: 'reduced', from: 'c' } },
      { output: { id: '3', re: ['ab'], ty: ['Text'], to: 'c' } },
    );
  });
});
