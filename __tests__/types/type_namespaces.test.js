import { expectBehavior } from '../helpers.js';

// A type's block of functions: reached through the type (`Item.label(i)`, `|>`,
// `:label = Item`). On a cell of the type, `i.label` is `Item.label(i)`, and `i.bump!`
// is `i <- Item.bump(i)` for an entry that takes the type and gives one back.
// notes/type-namespaces-2026-11-25.md, notes/type-namespaces-settled-2026-11-27.md.

describe('a type namespace', () => {
  const script = `
    term Item(count: Integer) {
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

    term Lines(Text) {
      as List[Text] = (lines) -> {
        text Text = ...lines
        Text.split(text, ",")
      }
      as Integer = (lines) -> {
        text Text = ...lines
        Text.size(text)
      }
    }
    term Point(Integer, Integer) {
      as Text = (point) -> {
        x, y = ...point
        "#{x}, #{y}"
      }
    }
    term Span(from: Integer, to: Integer) {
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
      { input: { id: '1', op: 'label', fr: 'c' } },
      { output: { id: '1', re: 'n=4', ty: 'Text', to: 'c' } },
    );
  });

  it('calls a sibling by its bare name', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'sibling', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
    );
  });

  it('takes a value piped in', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'pipe', fr: 'c' } },
      { output: { id: '1', re: 'n=7', ty: 'Text', to: 'c' } },
    );
  });

  it('destructured out of the type, under its name or another', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'destructured', fr: 'c' } },
      { output: { id: '1', re: 'n=3', ty: 'Text', to: 'c' } },
    );
  });

  it('on a cell: a bang updates it, a dot reads it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bump!', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', op: 'read', fr: 'c' } },
      { output: { id: '2', re: 'n=1', ty: 'Text', to: 'c' } },
    );
  });

  it('a cell overwritten from another type, through an entry that builds the type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'from!', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', op: 'read', fr: 'c' } },
      { output: { id: '2', re: 'n=4', ty: 'Text', to: 'c' } },
    );
  });

  it('on a local cell', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'local', fr: 'c' } },
      { output: { id: '1', re: 'n=6', ty: 'Text', to: 'c' } },
    );
  });

  describe('a type presents itself', () => {
    it('as a List, through its List presentation', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: 'list', fr: 'c' } },
        { output: { id: '1', re: { value: ['a', 'b'] }, ty: { value: ['%t', 'List', ['Text', 'Text']] }, to: 'c' } },
      );
    });

    it('as an Integer, from a name of the type', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: 'size', fr: 'c' } },
        { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
      );
    });

    it('a spread reads the stored value, whatever it presents itself as', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: 'stored', fr: 'c' } },
        { output: { id: '1', re: 'q', ty: 'Text', to: 'c' } },
      );
    });

    it('a type of several positional fields', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: 'point', fr: 'c' } },
        { output: { id: '1', re: '3, 4', ty: 'Text', to: 'c' } },
      );
    });

    it('a type of named fields, its param typed', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: 'span', fr: 'c' } },
        { output: { id: '1', re: 5, ty: 'Integer', to: 'c' } },
      );
    });
  });
});

// A type presents itself as other types: `as T = (v) -> …` takes the type's value,
// which its body destructures. A typed bind of another type reads through the
// matching one.
describe('an entry of a type\'s block takes more clauses with <<', () => {
  const script = `
    term Item(count: Integer) {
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
      { input: { id: '1', op: 'list', fr: 'c' } },
      { output: { id: '1', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'text', fr: 'c' } },
      { output: { id: '2', re: 4, ty: 'Integer', to: 'c' } },
    );
  });

  it('through |> and destructured out of the type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'pipe', fr: 'c' } },
      { output: { id: '1', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'destructured', fr: 'c' } },
      { output: { id: '2', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it('a cell overwritten through the added clause', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'reset!', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', test: { get: '~i' }, fr: 't' } },
      { output: { id: '2', re: { count: 3 }, ty: ':Item', to: 't' } },
    );
  });
});

