import { expectBehavior } from '../helpers.js';

// A call to the actor's own function, as a built-in method's arg, is its reply read as the
// type the function gives, as it is when bound first: `List.size(f())` is `List.size(xs)`
// of `xs List[Text] = f()`. A view read on a cell is a call to the type's entry. An Integer
// reply is a List's value, alone or in arithmetic, whatever type the handler replies.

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
  ns *List[Integer] = [1]
  twice = (n Integer) : Integer -> n * 2
  @go = (n Integer) : Integer -> List.size(List.append(ns, twice(n)))
  @has = (n Integer) : Boolean -> List.contains(ns, twice(n) - 1)
  @found = (n Integer) : Integer -> List.index_of(List.append(ns, twice(n)), twice(n)) ?? -1
`;

describe('an own call as a built-in method\'s arg', () => {
  it('a List reply is a List to List.size', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'count', fr: 'c' } },
      { output: { id: '1', re: 2, ty: 'Integer', to: 'c' } },
    );
  });

  it('a view read on a cell is too', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'view', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
    );
  });

  it('a Text reply is a Text to a Text method', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'text', fr: 'c' } },
      { output: { id: '1', re: 'ada', ty: 'Text', to: 'c' } },
    );
  });

  it('an Integer reply is an index to List.at, as a later arg', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'at', fr: 'c' } },
      { output: { id: '1', re: 'b', ty: 'Text', to: 'c' } },
    );
  });

  it('an Integer reply is a value to List.append, List.contains and List.index_of', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { go: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { has: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: true, ty: 'Boolean', to: 'c' } },
      { input: { id: '3', op: { has: 2 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: false, ty: 'Boolean', to: 'c' } },
      { input: { id: '4', op: { found: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '4', re: 1, ty: 'Integer', to: 'c' } },
    );
  });
});
