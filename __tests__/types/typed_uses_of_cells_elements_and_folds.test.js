import { expectBehavior } from '../helpers.js';

// A value of a known type at a typed use, where a target holds it untyped until it's read (a
// cell's, a list's element, a fold's, a record's field), as the bv board writes them
// (kanban/bv/__main__.bv, model/tickets.bv, model/board.bv): in a handler, in a local function,
// in a branch and in a map's function.

const script = `
  term Col(slug: Text, name: Text)
  flags *List[Boolean] = [true, false]
  count *Integer = 3
  height *Integer = 24
  peekTop *Integer = 30
  cols *List[Col] = [Col(slug: "a", name: ""), Col(slug: "b", name: "Bee")]
  printing = count == 4
  watching = count == 3
  shown = if (printing or watching) "shown" else "hidden"

  paint! = {
    space Integer = Math.max(1, height - 4)
    peekTop <- Math.max(0, peekTop - space)
  }
  @paint! = () : Integer -> {
    paint!
    peekTop
  }
  @fitted = (w Integer) -> "#{Math.min(height, w)}"
  @matched = (line Text) -> {
    if (Text.contains(line, /^[a-z]+$/)) Text.replace(line, /[aeiou]+/, "-") else Text.after(line, /#[ \\t]+/)
  }
  @own = (i Integer) -> {
    own = i >= 0 and List.at(flags, i)
    own
  }
  @scrolled = (hs List[Integer], start Integer) -> {
    top *Integer = start
    repeat while top < 2 and List.sum(List.from(hs, top)) > 3 { top <- top + 1 }
    top
  }
  @sums = (hs List[Integer]) -> {
    ys List[Integer] = List.map(hs) (h Integer) -> {
      y Integer = List.sum(List.take(hs, h))
      y
    }
    ys
  }
  @stale = (q Integer) -> {
    stale *List[Boolean] = []
    old = q > 2
    stale <- List.append(stale, old)
    stale
  }
  @mark = (c Text) -> {
    mark = c >= "\\u{300}" and c <= "\\u{36F}"
    mark
  }
  @found = (xs List[Text]) -> {
    i *Integer = 0
    at *Integer = 0 - 1
    repeat while i < List.size(xs) {
      at <- if (List.at(xs, i) == "b") i else at
      i <- i + 1
    }
    at
  }
  counted! = (cards List[Text], cw Integer) -> {
    if cw > 100 { count <- 0 }
    at = List.index_of(cards, "x")
    if at >= 0 { return at }
    was = count
    if was == count { count <- count + 1 }
    return count
  }
  @counted! = (cards List[Text]) : Integer -> {
    n Integer = counted!(cards, 3)
    n
  }
  @named = (i Integer) -> {
    here = if (List.size(cols) == 0) "" else (List.at(cols, i) as Col).slug
    c = List.at(cols, i) as Col
    name = if (c.name == "") c.slug else c.name
    "#{here} #{name}"
  }
  @shown = { shown }
  @known = (specs List[Text]) -> {
    slugs List[Text] = List.map(specs) (spec) -> {
      first = Text.before(spec, " ")
      slug = if (first == "*") "inbox" else first
      slug
    }
    slugs
  }
`;

describe('typed uses of cells, elements and folds', () => {
  it('a cell\'s arithmetic in a local function\'s Math.max', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'paint!', from: 'c' } },
      { output: { id: '1', re: 10, ty: 'Integer', to: 'c' } },
    );
  });

  it('a cell in Math.min', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[80], 'fitted'], ty: 'Integer', from: 'c' } },
      { output: { id: '1', re: '24', ty: 'Text', to: 'c' } },
    );
  });

  it('a regex on a Text param: contains and replace', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['board'], 'matched'], ty: 'Text', from: 'c' } },
      { output: { id: '1', re: 'b-rd', ty: 'Text', to: 'c' } },
    );
  });

  it('a regex on a Text param: after', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['## Title'], 'matched'], ty: 'Text', from: 'c' } },
      { output: { id: '1', re: 'Title', ty: 'Text', to: 'c' } },
    );
  });

  it('a Boolean list\'s element as an and\'s operand', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[0], 'own'], ty: 'Integer', from: 'c' } },
      { output: { id: '1', re: true, ty: 'Boolean', to: 'c' } },
    );
  });

  it('a sum compared in a loop\'s condition', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[[3, 2, 1], 0], 'scrolled'], ty: [['%t', 'List', ['Integer', 'Integer', 'Integer']], 'Integer'], from: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it('a sum bound as an Integer in a map\'s function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[[3, 2, 1]], 'sums'], ty: ['%t', 'List', ['Integer', 'Integer', 'Integer']], from: 'c' } },
      { output: { id: '1', re: [6, 5, 3], ty: ['%t', 'List', ['Integer', 'Integer', 'Integer']], to: 'c' } },
    );
  });

  it('a Boolean local appended to a list', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[5], 'stale'], ty: 'Integer', from: 'c' } },
      { output: { id: '1', re: true, ty: ['%t', 'List', 'Boolean'], to: 'c' } },
    );
  });

  it('a Text ordered against literals', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['\u0301'], 'mark'], ty: 'Text', from: 'c' } },
      { output: { id: '1', re: true, ty: 'Boolean', to: 'c' } },
    );
  });

  it('an if of local cells written to one, and its value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[['a', 'b', 'c']], 'found'], ty: ['%t', 'List', ['Text', 'Text', 'Text']], from: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it('a cell read bound untyped after a guard, in a local function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['a'], 'counted!'], ty: ['%t', 'List', 'Text'], from: 'c' } },
      { output: { id: '1', re: 4, ty: 'Integer', to: 'c' } },
    );
  });

  it('a record\'s field, of an element and of a bind of one, in an if', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[0], 'named'], ty: 'Integer', from: 'c' } },
      { output: { id: '1', re: 'a a', ty: 'Text', to: 'c' } },
    );
  });

  it('a file-level Boolean bind in an or', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'shown', from: 'c' } },
      { output: { id: '1', re: 'shown', ty: 'Text', to: 'c' } },
    );
  });

  it('a Text if of a literal beside a local, in a map\'s function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[['* Inbox', 'done Done']], 'known'], ty: ['%t', 'List', ['Text', 'Text']], from: 'c' } },
      { output: { id: '1', re: ['inbox', 'done'], ty: ['%t', 'List', ['Text', 'Text']], to: 'c' } },
    );
  });
});
