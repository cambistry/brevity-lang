import { expectBehavior } from '../helpers.js';

// A typed value's List field goes on the wire as an array, and comes in as one.
describe('a typed value\'s List fields on the wire', () => {
  const script = `
    term Column(slug: Text, cards: List[Text])
    term Pair(Text, List[Integer])
    term Board(name: Text, first: Column, columns: List[Column])
    @named = {
      xs List[Text] = List.filter(["a", "", "b"]) (x) -> { x != "" }
      c Column = Column(slug: "s", cards: xs)
      return c
    }
    @positional = {
      p Pair = Pair("p", [1, 2])
      return p
    }
    @listed = {
      cs List[Column] = [Column(slug: "s", cards: ["a"]), Column(slug: "t", cards: [])]
      return cs
    }
    @count = (c Column) -> {
      n Integer = List.size(c.cards)
      return n
    }
    @nested = {
      c Column = Column(slug: "s", cards: ["a", "b"])
      b Board = Board(name: "n", first: c, columns: [c])
      return b
    }
    named = (spec Text) -> Column(slug: spec, cards: [])
    @viaFn = {
      known List[Column] = List.map(["a", "b"]) (s) -> { named(s) }
      slugs List[Text] = List.map(known) (c) -> { c.slug }
      return slugs
    }
    @typed = {
      known List[Column] = List.map(["a", "b"]) (s) -> { Column(slug: s, cards: []) }
      slugs List[Text] = List.map(known) (c Column) -> {
        x Text = c.slug
        x
      }
      return slugs
    }
    @last = (b Board) -> {
      c Column = b.first
      t = List.last(c.cards) as Text
      return t
    }
    @chosen = {
      cs List[Column] = [Column(slug: "a", cards: []), Column(slug: "inbox", cards: [])]
      filled List[Column] = List.map(cs) (c Column) -> { if (c.slug == "inbox") Column(slug: c.slug, cards: ["x"]) else c }
      kept List[Column] = List.filter(filled) (c Column) -> { List.size(c.cards) > 0 }
      return kept
    }
  `;

  it('a List field of named fields', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'named', from: 'c' } },
      { output: { id: '1', re: [{ slug: 's', cards: ['a', 'b'] }], ty: ':Column', to: 'c' } },
    );
  });

  it('a List field in position', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'positional', from: 'c' } },
      { output: { id: '1', re: ['p', [1, 2]], ty: ':Pair', to: 'c' } },
    );
  });

  it('in a List of the type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'listed', from: 'c' } },
      { output: { id: '1', re: [[{ slug: 's', cards: ['a'] }], [{ slug: 't', cards: [] }]], ty: ['%t', 'List', [':Column']], to: 'c' } },
    );
  });

  it('a List field read from an arg', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[{ slug: 's', cards: ['a', 'b', 'c'] }], 'count'], ty: [':Column'], from: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
    );
  });

  it('a field of another type, alone and in a List, in its wire form', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'nested', from: 'c' } },
      { output: { id: '1', re: [{ name: 'n', first: [{ slug: 's', cards: ['a', 'b'] }], columns: [[{ slug: 's', cards: ['a', 'b'] }]] }], ty: ':Board', to: 'c' } },
    );
  });

  it('a lambda\'s value given by a call of the actor\'s function, a value of the type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaFn', from: 'c' } },
      { output: { id: '1', re: ['a', 'b'], ty: ['%t', 'List', ['Text']], to: 'c' } },
    );
  });

  it('a field of a typed lambda param, bound as its type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'typed', from: 'c' } },
      { output: { id: '1', re: ['a', 'b'], ty: ['%t', 'List', ['Text']], to: 'c' } },
    );
  });

  it('a lambda\'s value of the type, made or given back, read by the next lambda', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'chosen', from: 'c' } },
      { output: { id: '1', re: [[{ slug: 'inbox', cards: ['x'] }]], ty: ['%t', 'List', [':Column']], to: 'c' } },
    );
  });

  it('a field of another type read from an arg', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[{ name: 'n', first: [{ slug: 's', cards: ['a', 'z'] }], columns: [] }], 'last'], ty: [':Board'], from: 'c' } },
      { output: { id: '1', re: 'z', ty: 'Text', to: 'c' } },
    );
  });
});

// A List a type's function gives is a List, whatever it holds: an empty one is not taken for a
// value of the type.
describe('a List given by a type\'s function', () => {
  const script = `
    term Lines(Text) {
      @lines = (ls Lines) -> {
        t Text = ...ls
        List.filter(Text.lines(t)) (l) -> { l != "" }
      }
    }
    @cards = (s Text) -> {
      ls Lines = Lines(s)
      xs List[Text] = Lines.lines(ls)
      return xs
    }
  `;

  it('with items', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: ['a\n\nb', 'cards'], ty: ['Text'], from: 'c' } },
      { output: { id: '1', re: ['a', 'b'], ty: ['%t', 'List', ['Text']], to: 'c' } },
    );
  });

  it('empty', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: ['', 'cards'], ty: ['Text'], from: 'c' } },
      { output: { id: '1', re: [[]], ty: [['%t', 'List', ['Text']]], to: 'c' } },
    );
  });
});
