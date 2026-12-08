import { compileSource, expectBehavior } from '../helpers.js';

// A type's block of functions: reached through the type (`Item.label(i)`, `|>`,
// `:label = Item`). On a cell of the type, `i.label` is `Item.label(i)`, and `i.bump!`
// is `i <- Item.bump(i)` for an entry that takes the type and gives one back.
// notes/type-namespaces-2026-11-25.md, notes/type-namespaces-settled-2026-11-27.md.

describe('a type namespace', () => {
  const script = `
    type Item(count: Integer) {
      @bump = (i Item) -> Item(count: i.count + 1)
      @label = (i Item) -> "n=#{i.count}"
      @twice = (i Item) -> bump(bump(i))
      @from = (t Text) -> Item(count: Text.size(t))
    }
    i *Item = Item(count: 0)
    @label = { x Text = Item.label(Item(count: 4)); return x }
    @sibling = { x Item = Item.twice(Item(count: 1)); return x.count }
    @pipe = { x Text = Item(count: 7) |> Item.label; return x }
    @destructured = {
      :label, twice: tw = Item
      x Item = tw(Item(count: 1))
      y Text = label(x)
      return y
    }
    @bump! = { i.bump! }
    @read = { x Text = i.label; return x }
    @from! = { i <- Item.from("abcd") }
    @local = {
      j *Item = Item(count: 5)
      j.bump!
      x Text = j.label
      return x
    }

    type Lines(Text) {
      as List[Text] = (lines) -> {
        text Text = ...lines
        Text.split(text, ",")
      }
      as Integer = (lines) -> {
        text Text = ...lines
        Text.size(text)
      }
    }
    type Point(Integer, Integer) {
      as Text = (point) -> {
        x, y = ...point
        "#{x}, #{y}"
      }
    }
    type Span(from: Integer, to: Integer) {
      as Integer = (span Span) -> span.to - span.from
    }
    @list = {
      xs List[Text] = Lines("a,b")
      return value: xs
    }
    @size = {
      ls Lines = Lines("abc")
      k Integer = ls
      return k
    }
    @stored = {
      ls Lines = Lines("q")
      (text) = ...ls
      return text
    }
    @point = {
      t Text = Point(3, 4)
      return t
    }
    @span = {
      s Span = Span(from: 2, to: 7)
      k Integer = s
      return k
    }
  `;

  it('an entry, called through the type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'label', from: 'c' } },
      { output: { id: '1', re: ['n=4'], ty: ['Text'], to: 'c' } },
    );
  });

  it('calls a sibling by its bare name', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'sibling', from: 'c' } },
      { output: { id: '1', re: [3], ty: ['Integer'], to: 'c' } },
    );
  });

  it('takes a value piped in', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'pipe', from: 'c' } },
      { output: { id: '1', re: ['n=7'], ty: ['Text'], to: 'c' } },
    );
  });

  it('destructured out of the type, under its name or another', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'destructured', from: 'c' } },
      { output: { id: '1', re: ['n=3'], ty: ['Text'], to: 'c' } },
    );
  });

  it('on a cell: a bang updates it, a dot reads it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bump!', from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'read', from: 'c' } },
      { output: { id: '2', re: ['n=1'], ty: ['Text'], to: 'c' } },
    );
  });

  it('a cell overwritten from another type, through an entry that builds the type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'from!', from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'read', from: 'c' } },
      { output: { id: '2', re: ['n=4'], ty: ['Text'], to: 'c' } },
    );
  });

  it('on a local cell', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'local', from: 'c' } },
      { output: { id: '1', re: ['n=6'], ty: ['Text'], to: 'c' } },
    );
  });

  describe('a type presents itself', () => {
    it('as a List, through its List presentation', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: 'list', from: 'c' } },
        { output: { id: '1', re: [{ value: ['a', 'b'] }], ty: [{ value: ['%t', 'List', ['Text']] }], to: 'c' } },
      );
    });

    it('as an Integer, from a name of the type', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: 'size', from: 'c' } },
        { output: { id: '1', re: [3], ty: ['Integer'], to: 'c' } },
      );
    });

    it('a spread reads the stored value, whatever it presents itself as', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: 'stored', from: 'c' } },
        { output: { id: '1', re: ['q'], ty: ['Text'], to: 'c' } },
      );
    });

    it('a type of several positional fields', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: 'point', from: 'c' } },
        { output: { id: '1', re: ['3, 4'], ty: ['Text'], to: 'c' } },
      );
    });

    it('a type of named fields, its param typed', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: 'span', from: 'c' } },
        { output: { id: '1', re: [5], ty: ['Integer'], to: 'c' } },
      );
    });
  });
});

// A type presents itself as other types: `as T = (v) -> …` takes the type's value,
// which its body destructures. A typed bind of another type reads through the
// matching one.
describe('an entry of a type\'s block takes more clauses with <<', () => {
  const script = `
    type Item(count: Integer) {
      @from = (xs List[Text]) -> Item(count: List.size(xs))
      @from << (t Text) -> Item(count: Text.size(t))
    }
    i *Item = Item(count: 0)
    @list = { x Item = Item.from(["a", "b"]); return x.count }
    @text = { x Item = Item.from("abcd"); return x.count }
    @pipe = { x Item = "hello" |> Item.from; return x.count }
    @destructured = { :from = Item; x Item = from(["q"]); return x.count }
    @reset! = { i <- Item.from("xyz") }
  `;

  it('each call reaches the clause for what it is given', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'list', from: 'c' } },
      { output: { id: '1', re: [2], ty: ['Integer'], to: 'c' } },
      { input: { id: '2', op: 'text', from: 'c' } },
      { output: { id: '2', re: [4], ty: ['Integer'], to: 'c' } },
    );
  });

  it('through |> and destructured out of the type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'pipe', from: 'c' } },
      { output: { id: '1', re: [5], ty: ['Integer'], to: 'c' } },
      { input: { id: '2', op: 'destructured', from: 'c' } },
      { output: { id: '2', re: [1], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a cell overwritten through the added clause', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'reset!', from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', test: { get: '~i' }, from: 't' } },
      { output: { id: '2', re: [[{ count: 3 }]], ty: [':Item'], to: 't' } },
    );
  });
});

describe('a type presents itself — compile errors', () => {
  it('no presentation as the bind\'s type', () => {
    expect(() => compileSource(`
      type Lines(Text) {
        as Integer = (lines) -> 1
      }
      @go = { b Boolean = Lines("a"); return b }
    `)).toThrow("'b' is declared Boolean, and 'Lines' presents itself as 'Integer': its fields are read from its spread, '… = ...Lines(…)'");
  });

  it('a presentation takes the value: not no param', () => {
    expect(() => compileSource(`
      type Lines(Text) {
        as Integer = () -> 1
      }
      @go = () -> 1
    `)).toThrow("'as Integer' in the block of 'type Lines' takes the type's value, one param: '(v) -> …'");
  });

  it('a presentation takes the value: not two params', () => {
    expect(() => compileSource(`
      type Pair(Integer, Integer) {
        as Integer = (a, b) -> 1
      }
      @go = () -> 1
    `)).toThrow("'as Integer' in the block of 'type Pair' takes the type's value, one param: '(v) -> …'");
  });

  it('a presentation takes the value: not a param of another type', () => {
    expect(() => compileSource(`
      type Lines(Text) {
        as Integer = (text Text) -> 1
      }
      @go = () -> 1
    `)).toThrow("'as Integer' in the block of 'type Lines' takes the type's value, one param: '(v) -> …'");
  });
});

describe('a type namespace — compile errors', () => {
  it('<< on an entry before its =', () => {
    expect(() => compileSource(`
      type Item(count: Integer) {
        @from << (t Text) -> Item(count: Text.size(t))
        @from = (xs List[Text]) -> Item(count: List.size(xs))
      }
      @go = () -> 1
    `)).toThrow("'@from' << used before '@from' is defined with '=', in the block of 'type Item'");
  });

  it('holds functions and constants: no cell', () => {
    expect(() => compileSource(`
      type Item(count: Integer) {
        n *Integer = 0
      }
      @go = () -> 1
    `)).toThrow("'n' in the block of 'type Item': a type's block holds functions and constants, and this is a cell");
  });

  it('holds functions and constants: no cell in a destructure', () => {
    expect(() => compileSource(`
      type Item(count: Integer) {
        @n *Integer, k = 0, 1
      }
      @go = () -> 1
    `)).toThrow("'@n' in the block of 'type Item': a type's block holds functions and constants, and this is a cell");
  });

  it('a function that writes', () => {
    expect(() => compileSource(`
      type Item(count: Integer) {
        bump! = (i Item) -> i
      }
      @go = () -> 1
    `)).toThrow("'bump!' in the block of 'type Item': a type's functions write nothing, so none takes '!'");
  });

  it('a protected member, from outside the block', () => {
    expect(() => compileSource(`
      type Item(count: Integer) {
        label = (i Item) -> "x"
      }
      @go = { x Text = Item.label(Item(count: 1)); return x }
    `)).toThrow("'Item.label': 'label' is protected to the block of 'type Item': only an '@' member is reached from outside it");
  });

  it('a private member, from outside the block', () => {
    expect(() => compileSource(`
      type Item(count: Integer) {
        #label = (i Item) -> "x"
      }
      @go = { x Text = Item.label(Item(count: 1)); return x }
    `)).toThrow("'Item.label': '#label' is private to the block of 'type Item': only an '@' member is reached from outside it");
  });

  it('a protected constant, from outside the block', () => {
    expect(() => compileSource(`
      type Item(count: Integer) {
        limit = 10
      }
      @go = { x Integer = Item.limit; return x }
    `)).toThrow("'Item.limit': 'limit' is protected to the block of 'type Item': only an '@' member is reached from outside it");
  });

  it('a member declared twice, under two sigils', () => {
    expect(() => compileSource(`
      type Item(count: Integer) {
        @label = (i Item) -> "x"
        #label = (i Item) -> "y"
      }
      @go = () -> 1
    `)).toThrow("'#label' in the block of 'type Item': 'label' is declared once");
  });

  it('a set of a constant', () => {
    expect(() => compileSource(`
      type Item(count: Integer) {
        @limit = 10
        set @limit = (i Item, n Integer) -> i
      }
      @go = () -> 1
    `)).toThrow("'set @limit' in the block of 'type Item': 'limit' is a constant, and has no set");
  });

  it("an entry with a field's name", () => {
    expect(() => compileSource(`
      type Item(count: Integer) {
        @count = (i Item) -> 1
      }
      @go = () -> 1
    `)).toThrow("'@count' in the block of 'type Item': 'Item' has a field 'count', and a member of the type can't share its name");
  });

  it('a function the type has no entry for', () => {
    expect(() => compileSource(`
      type Item(count: Integer) {
        @label = (i Item) -> "x"
      }
      @go = { x Text = Item.name(Item(count: 1)); return x }
    `)).toThrow("'Item.name': 'Item' has no function 'name'");
  });

  it('through a plain value, not a cell', () => {
    expect(() => compileSource(`
      type Item(count: Integer) {
        @label = (i Item) -> "x"
      }
      @go = { t Item = Item(count: 1); x Text = t.label; return x }
    `)).toThrow("'t.label': 'label' is a function of 'Item', reached through the type: write 'Item.label(t)'");
  });

  it('through any other value of the type', () => {
    expect(() => compileSource(`
      type Item(count: Integer) {
        @label = (i Item) -> "x"
      }
      @go = { t Item | null = Item(count: 1); x Text = (t ?? Item(count: 0)).label; return x }
    `)).toThrow("'.label': 'label' is a function of 'Item', reached through the type: write 'Item.label(…)'");
  });

  it("a bang with an entry that doesn't give the type back", () => {
    expect(() => compileSource(`
      type Item(count: Integer) {
        @label = (i Item) -> "x"
      }
      i *Item = Item(count: 0)
      @go! = { i.label! }
    `)).toThrow("'i.label!': 'Item.label' must take the type first and give the type back to update the cell");
  });

  it('declares no set', () => {
    expect(() => compileSource(`
      type Lines(Text) {
        set = (xs List[Text]) -> Lines("x")
      }
      @go = () -> 1
    `)).toThrow();
  });

  it('declares no self set', () => {
    expect(() => compileSource(`
      type Lines(Text) {
        self set = (xs List[Text]) -> "x"
      }
      @go = () -> 1
    `)).toThrow();
  });
});
