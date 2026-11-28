import { compileSource, expectBehavior } from '../helpers.js';

// A type's block of functions: reached through the type (`Item.label(i)`, `|>`,
// `:label = Item`). On a cell of the type, `i.label` is `Item.label(i)`, and `i.bump!`
// is `i <- Item.bump(i)` for an entry that takes the type and gives one back.
// notes/type-namespaces-2026-11-25.md, notes/type-namespaces-settled-2026-11-27.md.

describe('a type namespace', () => {
  const script = `
    type Item(count: Integer) {
      bump = (i Item) -> Item(count: i.count + 1)
      label = (i Item) -> "n=#{i.count}"
      twice = (i Item) -> bump(bump(i))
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
    @local = {
      j *Item = Item(count: 5)
      j.bump!
      x Text = j.label
      return x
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

  it('on a local cell', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'local', from: 'c' } },
      { output: { id: '1', re: ['n=6'], ty: ['Text'], to: 'c' } },
    );
  });
});

// A one-field type presents itself as other types: `self as T = (v) -> …` takes its
// stored value. A typed bind of another type reads through the matching one.
describe('a one-field type presents itself', () => {
  const script = `
    type Lines(Text) {
      self as List[Text] = (text) -> Text.split(text, ",")
      self as Integer = (text) -> Text.size(text)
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
      (text) = ls
      return text
    }
  `;

  it('as a List, through its List presentation', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'list', from: 'c' } },
      { output: { id: '1', re: [{ value: ['a', 'b'] }], ty: [{ value: 'List[Text]' }], to: 'c' } },
    );
  });

  it('as an Integer, from a name of the type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'size', from: 'c' } },
      { output: { id: '1', re: [3], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a destructure still reads the stored value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'stored', from: 'c' } },
      { output: { id: '1', re: ['q'], ty: ['Text'], to: 'c' } },
    );
  });
});

// A cell of a view type takes a write of another type through the matching `self set`,
// chosen by the written value's type. A set gives the new stored value; one may take the
// current value first. A set that fails fails the write, and the cell keeps its value.
describe('a cell of a view type takes writes through self set', () => {
  const script = `
    type Lines(Text) {
      self as List[Text] = (text) -> Text.split(text, ",")
      self set = (lines List[Text]) {
        [a, b] = lines
        return List.join(lines, ",")
      }
      self set = (text, n Integer) -> Text.repeat(text, n)
    }
    ls *Lines = Lines("a,b")
    @put! = { ls <- ["x", "y"] }
    @times! = { ls <- 2 }
    @bad! = { ls <- ["only"] }
    @read = { (text) = ls; return text }
  `;

  it('a List, through the List set', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'put!', from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'read', from: 'c' } },
      { output: { id: '2', re: ['x,y'], ty: ['Text'], to: 'c' } },
    );
  });

  it('a set that takes the current value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'times!', from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'read', from: 'c' } },
      { output: { id: '2', re: ['a,ba,b'], ty: ['Text'], to: 'c' } },
    );
  });

  it('a set that fails fails the write; the cell keeps its value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bad!', from: 'c' } },
      { output: { id: '1', ex: { 'bad!': 'error' }, to: 'c' } },
      { input: { id: '2', op: 'read', from: 'c' } },
      { output: { id: '2', re: ['a,b'], ty: ['Text'], to: 'c' } },
    );
  });
});

describe('a cell of a view type takes writes through self set — compile errors', () => {
  it('no set for the value written', () => {
    expect(() => compileSource(`
      type Lines(Text) {
        self set = (n Integer) -> "x"
      }
      ls *Lines = Lines("a")
      @go! = { ls <- true }
    `)).toThrow("'ls <- …': 'Lines' takes a write of 'Integer', and this value is another type");
  });

  it('the value written needs its type', () => {
    expect(() => compileSource(`
      type Lines(Text) {
        self set = (v) -> "x"
      }
      @go = () -> 1
    `)).toThrow("'self set' in the block of 'type Lines': the value written, 'v', needs its type, which a write is matched on");
  });

  it('a type of more than one field', () => {
    expect(() => compileSource(`
      type Pair(Integer, Integer) {
        self set = (n Integer) -> 1
      }
      @go = () -> 1
    `)).toThrow("'self set' in the block of 'type Pair': only a type of one field takes a write of another type, and 'Pair' has 2");
  });
});

describe('a one-field type presents itself — compile errors', () => {
  it('no presentation as the bind\'s type', () => {
    expect(() => compileSource(`
      type Lines(Text) {
        self as Integer = (text) -> Text.size(text)
      }
      @go = { b Boolean = Lines("a"); return b }
    `)).toThrow("'b': 'Lines' presents itself as 'Integer', not as the type 'b' is declared with");
  });

  it('a type of more than one field', () => {
    expect(() => compileSource(`
      type Pair(Integer, Integer) {
        self as Integer = (a) -> a
      }
      @go = () -> 1
    `)).toThrow("'self as Integer' in the block of 'type Pair': only a type of one field presents itself as another, and 'Pair' has 2");
  });

  it('a presentation takes the value', () => {
    expect(() => compileSource(`
      type Lines(Text) {
        self as Integer = () -> 1
      }
      @go = () -> 1
    `)).toThrow("'self as Integer' in the block of 'type Lines' takes the type's value, one param: '(v) -> …'");
  });
});

describe('a type namespace — compile errors', () => {
  it('holds functions only: no cell', () => {
    expect(() => compileSource(`
      type Item(count: Integer) {
        n *Integer = 0
      }
      @go = () -> 1
    `)).toThrow("'n' in the block of 'type Item': a type's block holds functions only, and this is a cell");
  });

  it('a function that writes', () => {
    expect(() => compileSource(`
      type Item(count: Integer) {
        bump! = (i Item) -> i
      }
      @go = () -> 1
    `)).toThrow("'bump!' in the block of 'type Item': a type's functions write nothing, so none takes '!'");
  });

  it('a public name', () => {
    expect(() => compileSource(`
      type Item(count: Integer) {
        @label = (i Item) -> "x"
      }
      @go = () -> 1
    `)).toThrow("'@label' in the block of 'type Item': a type's functions are reached through the type, so they take no '@': write 'label = …'");
  });

  it("an entry with a field's name", () => {
    expect(() => compileSource(`
      type Item(count: Integer) {
        count = (i Item) -> 1
      }
      @go = () -> 1
    `)).toThrow("'count' in the block of 'type Item': 'Item' has a field 'count', and a function of the type can't share its name");
  });

  it('a function the type has no entry for', () => {
    expect(() => compileSource(`
      type Item(count: Integer) {
        label = (i Item) -> "x"
      }
      @go = { x Text = Item.name(Item(count: 1)); return x }
    `)).toThrow("'Item.name': 'Item' has no function 'name'");
  });

  it('through a plain value, not a cell', () => {
    expect(() => compileSource(`
      type Item(count: Integer) {
        label = (i Item) -> "x"
      }
      @go = { t Item = Item(count: 1); x Text = t.label; return x }
    `)).toThrow("'t.label': 'label' is a function of 'Item', reached through the type: write 'Item.label(t)'");
  });

  it("a bang with an entry that doesn't give the type back", () => {
    expect(() => compileSource(`
      type Item(count: Integer) {
        label = (i Item) -> "x"
      }
      i *Item = Item(count: 0)
      @go! = { i.label! }
    `)).toThrow("'i.label!': 'Item.label' must take the type first and give the type back to update the cell");
  });
});
