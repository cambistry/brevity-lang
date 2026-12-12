import { expectBehavior } from '../helpers.js';

// An `if`'s value and its condition, of what a cell, a list's element or a literal holds, as the
// bv board's paint writes them (kanban/bv/__main__.bv): a Text `if` of literals, a condition that
// is a list's element or a record's field, `and` of cells, and an index held in a cell.

const script = `
  term Claim(slug: Text, agent: Boolean)
  stale *List[Boolean] = [true, false]
  dragging *Boolean = true
  busy *Boolean = false
  @dim = (i Integer) -> {
    d Text = if (List.at(stale, i)) "\\u{1b}[2m" else ""
    return d
  }
  @who = (agent Boolean) -> {
    c = Claim(slug: "a", agent: agent)
    a Text = if (c.agent) "agent" else "person"
    return a
  }
  @moving = (kind Text) -> {
    m Boolean = if (kind == "drag" and dragging and not busy) true else false
    return m
  }
  @rows = (xs List[Integer]) -> {
    i *Integer = 0
    total *Integer = 0
    repeat while i < List.size(xs) {
      x Integer = if (i > 0) List.at(xs, i) as Integer else 0
      total <- total + x
      i <- i + 1
    }
    return total
  }
`;

describe('an if of cells, elements and literals', () => {
  it('a Text if of literals, on a list\'s element', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[0], 'dim'], ty: 'Integer', from: 'c' } },
      { output: { id: '1', re: '\u001b[2m', ty: 'Text', to: 'c' } },
    );
  });

  it('its other branch', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: [[1], 'dim'], ty: 'Integer', from: 'c' } },
      { output: { id: '2', re: '', ty: 'Text', to: 'c' } },
    );
  });

  it('a condition that is a record\'s field', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[true], 'who'], ty: 'Boolean', from: 'c' } },
      { output: { id: '1', re: 'agent', ty: 'Text', to: 'c' } },
    );
  });

  it('and of cells in a condition', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['drag'], 'moving'], ty: 'Text', from: 'c' } },
      { output: { id: '1', re: true, ty: 'Boolean', to: 'c' } },
    );
  });

  it('an index held in a cell, in an if\'s branch', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[[5, 6, 7]], 'rows'], ty: ['%t', 'List', ['Integer', 'Integer', 'Integer']], from: 'c' } },
      { output: { id: '1', re: 13, ty: 'Integer', to: 'c' } },
    );
  });
});
