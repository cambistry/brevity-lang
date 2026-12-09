import { expectBehavior } from '../helpers.js';

// A call to the actor's own function, as a built-in method's arg, is its reply read as the
// type the function gives, as it is when bound first: `List.size(f())` is `List.size(xs)`
// of `xs List[Text] = f()`. A view read on a cell is a call to the type's entry.

const script = `
  term Doc(Text) {
    @words = (d Doc) -> {
      t Text = ...d
      Text.split(t, " ")
    }
  }
  d *Doc = Doc("a b c")
  parts = (t Text) -> Text.split(t, ",")
  name = () -> "ada-lovelace"
  xs List[Text] = ["a", "b", "c"]
  row = () -> 1
  @count = {
    n Integer = List.size(parts("x,y"))
    return n
  }
  @view = {
    n Integer = List.size(d.words)
    return n
  }
  @text = {
    t Text = Text.before(name(), "-")
    return t
  }
  @at = {
    t Text | null = List.at(xs, row())
    return t
  }
`;

describe('an own call as a built-in method\'s arg', () => {
  it('a List reply is a List to List.size', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'count', from: 'c' } },
      { output: { id: '1', re: [2], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a view read on a cell is too', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'view', from: 'c' } },
      { output: { id: '1', re: [3], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a Text reply is a Text to a Text method', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'text', from: 'c' } },
      { output: { id: '1', re: ['ada'], ty: ['Text'], to: 'c' } },
    );
  });

  it('an Integer reply is an index to List.at, as a later arg', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'at', from: 'c' } },
      { output: { id: '1', re: ['b'], ty: ['Text'], to: 'c' } },
    );
  });
});
