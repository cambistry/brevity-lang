import { expectBehavior } from '../helpers.js';

// Statements a block holds, as the bv board writes them (kanban/bv/model/tickets.bv, board.bv,
// sync.bv): an `if` statement last in a loop's body, a cell declared in an `if`'s block, a
// List function's lambda that writes a cell of the body around it, and a Tuple written out and
// bound in a lambda's body (a List function's, a local function's) or an `if`'s block, its field
// read.

const script = `
  term Meta(created: Text | null)
  @retried = (tries Integer) -> {
    n *Integer = 0
    done *Boolean = false
    repeat while not done {
      n <- n + 1
      if n == tries {
        done <- true
      }
    }
    return n
  }
  @drain = (start Integer) -> {
    total *Integer = 0
    if start > 0 {
      left *Integer = start
      repeat while left > 0 {
        total <- total + left
        left <- left - 1
      }
    }
    return total
  }
  @fresh = (xs List[Text]) -> {
    seen *List[Text] = []
    firsts List[Boolean] = List.map(xs) (x Text) -> {
      first = not List.contains(seen, x)
      seen <- List.append(seen, x)
      first
    }
    return firsts
  }
  @created = (cs List[Text]) -> {
    List.map(cs) (c Text) -> {
      m Meta = Meta(created: c)
      ...t = (created: m.created ?? "")
      t.created
    }
  }
  @branchTuple = (c Text) -> {
    r Text = if c == "" { "none" } else {
      ...t = (created: c, n: 1)
      t.created
    }
    return r
  }
  @lambdaTuple = (cs List[Text]) -> List.map(cs) (c Text) -> {
    ...t = (c, k: 2)
    t.k
  }
  @filtered = (cs List[Text]) -> List.filter(cs) (c Text) -> {
    ...t = (c, k: Text.size(c))
    t.k > 1
  }
  @localTuple = (c Text) -> {
    f = (x Text) -> {
      ...t = (created: x)
      t.created
    }
    return f(c)
  }
`;

describe('a loop\'s body, an if\'s block and an inlined lambda\'s', () => {
  it('an if statement last in a loop\'s body', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { retried: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
    );
  });

  it('a cell declared in an if\'s block', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { drain: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 6, ty: 'Integer', to: 'c' } },
    );
  });

  it('a List function\'s lambda writes a cell of the body around it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { fresh: ['a', 'b', 'a'] }, ty: ['%t', 'List', ['Text', 'Text', 'Text']], fr: 'c' } },
      { output: { id: '1', re: [true, true, false], ty: ['%t', 'List', ['Boolean', 'Boolean', 'Boolean']], to: 'c' } },
    );
  });

  it('a Tuple bound in a List function\'s lambda, its field the lambda\'s value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { created: ['2026-12-06', '2026-12-07'] }, ty: ['%t', 'List', ['Text', 'Text']], fr: 'c' } },
      { output: { id: '1', re: ['2026-12-06', '2026-12-07'], ty: ['%t', 'List', ['Text', 'Text']], to: 'c' } },
      { input: { id: '2', op: { lambdaTuple: ['a', 'b'] }, ty: ['%t', 'List', ['Text', 'Text']], fr: 'c' } },
      { output: { id: '2', re: [2, 2], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
      { input: { id: '3', op: { filtered: ['a', 'bb', 'cc'] }, ty: ['%t', 'List', ['Text', 'Text', 'Text']], fr: 'c' } },
      { output: { id: '3', re: ['bb', 'cc'], ty: ['%t', 'List', ['Text', 'Text']], to: 'c' } },
    );
  });

  it('a Tuple bound in a local function\'s body, its field the function\'s value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { localTuple: 'z' }, ty: 'Text', fr: 'c' } },
      { output: { id: '1', re: 'z', ty: 'Text', to: 'c' } },
    );
  });

  it('a Tuple bound in an if\'s block, its field the branch\'s value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { branchTuple: 'x' }, ty: 'Text', fr: 'c' } },
      { output: { id: '1', re: 'x', ty: 'Text', to: 'c' } },
    );
  });
});
