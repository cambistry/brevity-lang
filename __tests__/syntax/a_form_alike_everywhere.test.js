import { expectBehavior } from '../helpers.js';

// A form is read alike wherever it stands: an inherited cell written in an `if` block, an arg typed
// by `as` in a cell's dot call, a cell's `!` method in an `if` block, `List()` as `[]`, and a writer's expression body as its braced line.
describe('a form, alike wherever it stands', () => {
  const script = `
    @T = () -> *{} ^ { total *Integer = 5 }
    @U = @T ^ {
      @inIf! = (c Boolean) -> { if (c) { total <- total + 1 } }
      @total = { return total }
    }
    @bumpIf! = {
      @U.inIf!(true)
      @U.inIf!(false)
      return @U.total()
    }
    xs *List[Text] = []
    m *Map[Text, Text] = Map()
    @append! = (v Text | null) -> {
      xs.append!(v as Text)
      m.put!("k", v as Text)
      return xs, m
    }
    @appendIf! = (v Text) -> {
      if (v != "") { xs.append!(v) }
      return xs
    }
    ys *List[Integer] = List()
    @empty = { return ys }
    c *Integer = 0
    bump! = (x Integer) -> { c <- x }
    f! = () -> bump!(7)
    @viaExpression! = {
      f!()
      return c
    }
  `;

  it('an inherited cell written in an if block', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bumpIf!', fr: 'c' } },
      { output: { id: '1', re: 6, ty: 'Integer', to: 'c' } },
    );
  });

  it("an arg typed by as, in a cell's dot call", async () => {
    await expectBehavior(script,
      { input: { id: '2', op: { 'append!': 'a' }, ty: 'Text', fr: 'c' } },
      { output: { id: '2', re: ['a', ['k', 'a']], ty: [['%t', 'List', 'Text'], ['%t', 'Map', ['Text', 'Text']]], to: 'c' } },
    );
  });

  it("a cell's ! method in an if block is its write", async () => {
    await expectBehavior(script,
      { input: { id: '5', op: { 'appendIf!': 'b' }, ty: 'Text', fr: 'c' } },
      { output: { id: '5', re: 'b', ty: ['%t', 'List', 'Text'], to: 'c' } },
    );
  });

  it('List() is the empty List', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'empty', fr: 'c' } },
      { output: { id: '3', re: [], ty: ['%t', 'List'], to: 'c' } },
    );
  });

  it("a writer's expression body runs its line", async () => {
    await expectBehavior(script,
      { input: { id: '4', op: 'viaExpression!', fr: 'c' } },
      { output: { id: '4', re: 7, ty: 'Integer', to: 'c' } },
    );
  });
});
