import { expectBehavior } from '../helpers.js';

// Statements a block holds, as the bv board writes them (kanban/bv/model/tickets.bv, board.bv,
// sync.bv): an `if` statement last in a loop's body, a cell declared in an `if`'s block, and a
// List function's lambda that writes a cell of the body around it.

const script = `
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
`;

describe('a loop\'s body, an if\'s block and an inlined lambda\'s', () => {
  it('an if statement last in a loop\'s body', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[3], 'retried'], ty: 'Integer', from: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
    );
  });

  it('a cell declared in an if\'s block', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[3], 'drain'], ty: 'Integer', from: 'c' } },
      { output: { id: '1', re: 6, ty: 'Integer', to: 'c' } },
    );
  });

  it('a List function\'s lambda writes a cell of the body around it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[['a', 'b', 'a']], 'fresh'], ty: ['%t', 'List', ['Text', 'Text', 'Text']], from: 'c' } },
      { output: { id: '1', re: [true, true, false], ty: ['%t', 'List', ['Boolean', 'Boolean', 'Boolean']], to: 'c' } },
    );
  });
});
