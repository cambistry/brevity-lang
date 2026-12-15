import { expectBehavior } from '../helpers.js';

// A type's block is a singleton: its members follow an actor's rules. `@name` is public and
// reached from outside as `T.name`; a bare name is protected and `#name` private, reached only
// inside the block. Siblings are called by their bare names, and constants are members too.
// notes/a-type-s-block-is-a-singleton-2026-12-07.md.

describe("a type's block: its members", () => {
  const script = `
    term Grid(cells: List[Integer]) {
      @limit = 10
      step = 2
      @first Integer, last Integer = (1, 9)
      [low Integer, high Integer] = [0, 100]
      @clamp = (g Grid, n Integer) -> if (n > high) high else if (n < low) low else n
      @[i Integer] = (g Grid) -> List.at(g.cells, i)
      set @[i Integer] = (g Grid, v Integer) -> {
        rest = List.prepend(List.from(g.cells, i + 1), clamp(g, v))
        Grid(cells: List.concat(List.take(g.cells, i), rest))
      }
      @sum = (g Grid) -> total(g.cells) + #bonus(g)
      total = (xs List[Integer]) : Integer -> reduce(0, xs) (a Integer, x Integer) -> { a + x }
      #bonus = (g Grid) -> step * List.size(g.cells)
      @span = (g Grid) -> Grid.sum(g) + last - first
      @label = (g Grid) -> "#{List.size(g.cells)} cells"
      set @label = (g Grid, t Text) -> Grid(cells: List.append(g.cells, Text.size(t)))
    }
    g *Grid = Grid(cells: [1, 2, 3])
    @constants = { xs List[Integer] = [Grid.limit, Grid.first]; return xs }
    @sum = { x Integer = Grid.sum(g); return x }
    @span = { x Integer = Grid.span(g); return x }
    @entry = { x Integer | null = g[1]; return x }
    @put! = { g[0] <- 500 }
    @label = { x Text = g.label; return x }
    @relabel! = { g.label <- "abcd" }
    @cells = { return g.cells }
  `;

  it('a public constant, and one of a destructure, from outside', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'constants', from: 'c' } },
      { output: { id: '1', re: [10, 1], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
    );
  });

  it('a public member calls protected and private ones, and reads a protected constant', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'sum', from: 'c' } },
      { output: { id: '1', re: 12, ty: 'Integer', to: 'c' } },
    );
  });

  it('a member through the type, and a protected constant of a destructure', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'span', from: 'c' } },
      { output: { id: '1', re: 20, ty: 'Integer', to: 'c' } },
    );
  });

  it("an entry with '@', read and written, its put calling a sibling that reads a list destructure", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'entry', from: 'c' } },
      { output: { id: '1', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'put!', from: 'c' } },
      { output: { id: '2', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '3', op: 'cells', from: 'c' } },
      { output: { id: '3', re: [100, 2, 3], ty: ['%t', 'List', ['Integer', 'Integer', 'Integer']], to: 'c' } },
    );
  });

  it("a view with '@', read and written", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'label', from: 'c' } },
      { output: { id: '1', re: '3 cells', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: 'relabel!', from: 'c' } },
      { output: { id: '2', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '3', op: 'cells', from: 'c' } },
      { output: { id: '3', re: [1, 2, 3, 4], ty: ['%t', 'List', ['Integer', 'Integer', 'Integer', 'Integer']], to: 'c' } },
    );
  });
});

// In a type's block, `self` is the type: a param's type, a type pattern that opens one (alone,
// with no parens), and a construction. So it is in a type's block nested in an actor.
describe("self in a type's block", () => {
  const script = `
    term Doc(Text) {
      @body = self(t) -> t
      @title = (d self) -> "# #{body(d)}"
      @wrap = (t Text) -> self("[#{t}]")
      @pair = (self(a), b Text) -> "#{a}+#{b}"
    }
    W = *{
      term Tag(Text) {
        @make = (t Text) -> self("<#{t}>")
        @raw = self(t) -> t
      }
      @tag = (t Text) -> {
        x Text = Tag.raw(Tag.make(t))
        return x
      }
    }
    @wrapped = { x Text = Doc.body(Doc.wrap("x")); return x }
    @title = { x Text = Doc.title(Doc("hi")); return x }
    @pair = { x Text = Doc.pair(Doc("a"), "b"); return x }
    @nested = {
      w = W()
      x Text = w.tag("q")
      return x
    }
  `;

  it('a construction, and a lone type pattern that opens it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'wrapped', from: 'c' } },
      { output: { id: '1', re: '[x]', ty: 'Text', to: 'c' } },
    );
  });

  it("a param's type", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'title', from: 'c' } },
      { output: { id: '1', re: '# hi', ty: 'Text', to: 'c' } },
    );
  });

  it('a type pattern beside another param', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'pair', from: 'c' } },
      { output: { id: '1', re: 'a+b', ty: 'Text', to: 'c' } },
    );
  });

  it("in a type's block nested in an actor", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'nested', from: 'c' } },
      { output: { id: '1', re: '<q>', ty: 'Text', to: 'c' } },
    );
  });
});
