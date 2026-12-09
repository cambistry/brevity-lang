import { compileSource, expectBehavior } from '../helpers.js';

// `x[k]`: a subscript holds any expression, read by the receiver's `[]`. A List's is its
// element at an Integer index from 0; out of range it reads `null`.
// notes/bracket-access-2026-11-30.md.

describe('a List\'s []', () => {
  const script = `
    xs *List[Integer] = [10, 20, 30]
    @at = (i Integer) -> { x Integer | null = xs[i]; return x }
    @next = (i Integer) -> { x Integer | null = xs[i + 1]; return x }

    term Meta(status: Text, n: Integer) {
      @label = (m Meta) -> "#{m.status}/#{m.n}"
      set @status = (m Meta, s Text) -> Meta(status: "#{s}!", n: m.n)
    }
    term Board(List[Meta]) {
      @[i Integer] = (b Board) -> {
        ms List[Meta] = ...b
        ms[i] as Meta
      }
      set @[i Integer] = (b Board, m Meta) -> {
        ms List[Meta] = ...b
        Board(List.concat(List.take(ms, i), [m], List.from(ms, i + 1)))
      }
    }
    board *Board = Board([Meta(status: "a", n: 1), Meta(status: "b", n: 2)])
    @label = (i Integer) -> {
      s Text = board[i].label
      return s
    }
    @mark! = (i Integer, s Text) -> { board[i + 0].status <- s }
  `;

  it('an index from 0', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[0], 'at'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: [10], ty: ['Integer'], to: 'c' } },
    );
  });

  it('an expression as the index', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[1], 'next'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: [30], ty: ['Integer'], to: 'c' } },
    );
  });

  it('out of range reads null', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[5], 'at'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: [null], ty: ['null'], to: 'c' } },
    );
  });

  // A chain through an entry, by the view-chain rules: `c[k].a` reads through `[…]`, and
  // `c[k].a <- v` puts `a` into the entry, the entry back by `set […]`, and writes the cell.
  describe('a chain through an entry', () => {
    it('a read through the entry', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: [[1], 'label'], ty: [['Integer']], from: 'c' } },
        { output: { id: '1', re: ['b/2'], ty: ['Text'], to: 'c' } },
      );
    });

    it('a write through the entry', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: [[1, 'done'], 'mark!'], ty: [['Integer', 'Text']], from: 'c' } },
        { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
        { input: { id: '2', op: [[1], 'label'], ty: [['Integer']], from: 'c' } },
        { output: { id: '2', re: ['done!/2'], ty: ['Text'], to: 'c' } },
        { input: { id: '3', op: [[0], 'label'], ty: [['Integer']], from: 'c' } },
        { output: { id: '3', re: ['a/1'], ty: ['Text'], to: 'c' } },
      );
    });
  });
});

// A type's `[k K] = (v) -> …`: the key in the brackets, the value in the parens.
// `set [k K] = (v, x X) -> T` puts an entry, and `c[k] <- x` on a cell writes through it. A local
// bound to the type's value with no type written is of the type: its `[k]` is the entry.
describe('a type\'s []', () => {
  const script = `
    term Bag(List[Text]) {
      @[i Integer] = (b Bag) -> {
        xs List[Text] = ...b
        x Text | null = xs[i]
        x
      }
      @[name Text] << (b Bag) -> "#{name}?"
      set @[i Integer] = (b Bag, v Text) -> {
        xs List[Text] = ...b
        Bag(List.concat(List.take(xs, i), [v], List.from(xs, i + 1)))
      }
    }
    bag *Bag = Bag(["a", "b"])
    @get = (i Integer) -> {
      x Text | null = bag[i]
      return x
    }
    @named = (k Text) -> {
      x Text | null = bag[k]
      return x
    }
    @put! = (i Integer, v Text) -> { bag[i] <- v }
    @local = {
      b = Bag(["x", "y"])
      x Text | null = b[1]
      return x
    }
  `;

  it('an entry by its key', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[1], 'get'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: ['b'], ty: ['Text'], to: 'c' } },
    );
  });

  it('a missing key reads null', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[7], 'get'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: [null], ty: ['null'], to: 'c' } },
    );
  });

  it('a key of another type, by its clause', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['z'], 'named'], ty: [['Text']], from: 'c' } },
      { output: { id: '1', re: ['z?'], ty: ['Text'], to: 'c' } },
    );
  });

  it('an untyped local of the type, by a literal key', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'local', from: 'c' } },
      { output: { id: '1', re: ['y'], ty: ['Text'], to: 'c' } },
    );
  });

  it('a write through set [i]', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[0, 'q'], 'put!'], ty: [['Integer', 'Text']], from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: [[0], 'get'], ty: [['Integer']], from: 'c' } },
      { output: { id: '2', re: ['q'], ty: ['Text'], to: 'c' } },
      { input: { id: '3', op: [[1], 'get'], ty: [['Integer']], from: 'c' } },
      { output: { id: '3', re: ['b'], ty: ['Text'], to: 'c' } },
    );
  });
});

describe('[] — compile errors', () => {
  it('a value with no []', () => {
    expect(() => compileSource(`
      @f = { n Integer = 3; x Integer = n[1 + 1]; return x }
    `)).toThrow("'n[…]': Integer has no '[]'");
  });

  it('a type with no []', () => {
    expect(() => compileSource(`
      term Item(n: Integer)
      @f = { i Item = Item(n: 1); x Integer = i[0]; return x }
    `)).toThrow("'i[…]': 'Item' has no '@[…]'");
  });

  it('a type\'s as List[…] is not read through', () => {
    expect(() => compileSource(`
      term Lines(Text) {
        as List[Text] = (lines) -> {
          text Text = lines
          Text.split(text, ",")
        }
      }
      @f = { ls Lines = Lines("a,b"); x Text | null = ls[0]; return x }
    `)).toThrow("'ls[…]': 'Lines' has no '@[…]'");
  });

  it('a type with no set [] is read-only', () => {
    expect(() => compileSource(`
      term Bag(List[Text]) {
        @[i Integer] = (b Bag) -> "x"
      }
      bag *Bag = Bag(["a"])
      @f! = { bag[0] <- "y" }
    `)).toThrow("'bag[…] <- …': 'Bag' has no 'set […]', so its entries are read-only");
  });

  it('a value is no cell to write', () => {
    expect(() => compileSource(`
      term Bag(List[Text]) {
        @[i Integer] = (b Bag) -> "x"
        set @[i Integer] = (b Bag, v Text) -> b
      }
      @f! = { bag Bag = Bag(["a"]); bag[0] <- "y" }
    `)).toThrow("'bag[…] <- …': 'bag' is a value, not a cell, and '<-' writes a cell");
  });

  it('set [] needs a get', () => {
    expect(() => compileSource(`
      term Bag(List[Text]) {
        set @[i Integer] = (b Bag, v Text) -> b
      }
      @f = () -> 1
    `)).toThrow("'set @[i]' in the block of 'term Bag': 'Bag' has no '@[…]' for it to put");
  });

  it('[] takes one key', () => {
    expect(() => compileSource(`
      term Grid(List[Text]) {
        @[r Integer, c Integer] = (g Grid) -> "x"
      }
      @f = () -> 1
    `)).toThrow("'@[…]' in a type's block takes one key");
  });
});
