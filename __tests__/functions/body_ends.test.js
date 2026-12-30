import { expectBehavior } from '../helpers.js';

// A body ending on an `if` with an `else`, a branch of which returns: every other path replies
// what it ends on (a bind its bound value, notes/what-a-bind-evaluates-to-2026-12-06.md; a lone
// `if` falling through, `()`). A line of a branch that isn't its last runs as a statement.
describe('where a replying body ends', () => {
  const script = `
    texts *Map[Text, Text] = Map()
    n *Integer = 0
    Box = () -> *{
      m *Integer = 0
      @bump! = { m <- m + 1 }
      @m = { return m }
    }
    @falls = (c Boolean) -> { if (c) { return 1 } else { x = 2 } }
    @chain = (k Integer) -> { if (k == 1) { return 1 } else if (k == 2) { x = 5 } else { if (k > 5) { return 6 } } }
    @line! = (c Boolean) -> {
      if (c) {
        texts.put!("a", "b")
        n <- 1
      }
      return texts
    }
    @nested! = (c Boolean, d Boolean) -> {
      b = Box()
      if (c) {
        if (d) {
          b.bump!()
          n <- 3
        }
      }
      return b.m()
    }
  `;

  it('a branch beside a return replies its value, or () falling out of a lone if', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { falls: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { falls: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '2', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: { chain: 2 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: { chain: 7 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '4', re: 6, ty: 'Integer', to: 'c' } },
      { input: { id: '5', op: { chain: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '5', re: [], to: 'c' } },
    );
  });

  it("a branch's lines before its last run", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'line!': true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '1', re: ['a', 'b'], ty: ['%t', 'Map', ['Text', 'Text']], to: 'c' } },
      { input: { id: '2', op: { 'nested!': [true, true] }, ty: ['Boolean', 'Boolean'], fr: 'c' } },
      { output: { id: '2', re: 1, ty: 'Integer', to: 'c' } },
    );
  });
});

// A silent function's bare `return` ends the call: nothing after it runs, nothing is replied. A
// lone `if` holding one; one past statements; an `else if` chain; one nested in a branch; in a
// local silent function and a class's. A lambda's launch of an own silent function runs.
describe('where a silent body ends', () => {
  const script = `
    n *Integer = 0
    g. = { n <- n + 1 }
    Box = () -> *{
      m *Integer = 0
      @m = { return m }
      @gd. = (c Boolean) -> {
        if (c) { return }
        m <- m + 1
      }
      @ge. = (c Boolean) -> {
        if (c) { m <- 1 } else { return }
        m <- m + 10
      }
    }
    pair = () -> { return 1, k: 2 }
    @n = { return n }
    @early. = (c Boolean) -> {
      if (c) { return }
      n <- n + 1
    }
    @lone. = (c Boolean) -> { if (c) { return } }
    @stmts. = (c Boolean) -> {
      if (c) {
        n <- 50
        return
      }
      n <- n + 1
    }
    @chain. = (k Integer) -> {
      if (k == 1) { return } else if (k == 2) { n <- 20; return }
      n <- 30
    }
    @nested. = (c Boolean, d Boolean) -> {
      if (c) {
        if (d) { return }
        n <- 7
        return
      }
      n <- 8
    }
    @local. = (c Boolean) -> {
      f. = (b Boolean) -> {
        if (b) { return }
        g...
      }
      f.(c)
    }
    @box = (c Boolean) -> {
      b = Box()
      b.gd(c)...
      return b.m()
    }
    @launch. = {
      q. = () -> { g... }
      q.()
    }
    \\ A return where more than one path falls past it, or in a loop's body.
    @elseGuard. = (c Boolean) -> {
      if (c) { n <- 1 } else { return }
      n <- n + 10
    }
    @twoFall. = (k Integer) -> {
      if (k == 1) { return } else if (k == 2) { n <- 5 } else { n <- 7 }
      n <- n + 1
    }
    @inLoop. = (k Integer) -> {
      i *Integer = 0
      repeat while (i < k) {
        i <- i + 1
        if (i == 2) { return }
        n <- n + 1
      }
      n <- n + 1000
    }
    @lines. = (m Integer) -> {
      x = m
      if (m == 1) { return } else if (m == 2) { n <- 5 } else { n <- 7 }
      x = x + 1
      a, :k = pair()
      h = (j Integer) -> j * 10
      n <- n + x + h(a + k)
    }
    @ownLabel. = (c Boolean) -> {
      if (c) { n <- 1 } else { return }
      catch #return {
        n <- n + 5
        if (c) #return
        n <- 999
      }
    }
    @local2. = (c Boolean) -> {
      f. = (b Boolean) -> {
        if (b) { n <- 2 } else { return }
        n <- n + 20
      }
      f.(c)
    }
    @box2 = (c Boolean) -> {
      b = Box()
      b.ge(c)...
      return b.m()
    }
  `;

  it('a bare return ends the call, and what follows runs only past it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'early.': true }, ty: 'Boolean', fr: 'c' } },
      { input: { id: '2', op: { 'lone.': true }, ty: 'Boolean', fr: 'c' } },
      { input: { id: '3', op: { 'chain.': 1 }, ty: 'Integer', fr: 'c' } },
      { input: { id: '4', op: { 'nested.': [true, true] }, ty: ['Boolean', 'Boolean'], fr: 'c' } },
      { input: { id: '5', op: { 'local.': true }, ty: 'Boolean', fr: 'c' } },
      { input: { id: '6', op: 'n', fr: 'c' } },
      { output: { id: '6', re: 0, ty: 'Integer', to: 'c' } },
      { input: { id: '7', op: { box: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '7', re: 0, ty: 'Integer', to: 'c' } },
    );
  });

  it('past the return, the rest runs', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'early.': false }, ty: 'Boolean', fr: 'c' } },
      { input: { id: '2', op: 'n', fr: 'c' } },
      { output: { id: '2', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: { 'stmts.': true }, ty: 'Boolean', fr: 'c' } },
      { input: { id: '4', op: 'n', fr: 'c' } },
      { output: { id: '4', re: 50, ty: 'Integer', to: 'c' } },
      { input: { id: '5', op: { 'chain.': 2 }, ty: 'Integer', fr: 'c' } },
      { input: { id: '6', op: 'n', fr: 'c' } },
      { output: { id: '6', re: 20, ty: 'Integer', to: 'c' } },
      { input: { id: '7', op: { 'chain.': 3 }, ty: 'Integer', fr: 'c' } },
      { input: { id: '8', op: { 'nested.': [true, false] }, ty: ['Boolean', 'Boolean'], fr: 'c' } },
      { input: { id: '9', op: 'n', fr: 'c' } },
      { output: { id: '9', re: 7, ty: 'Integer', to: 'c' } },
      { input: { id: '10', op: { 'nested.': [false, false] }, ty: ['Boolean', 'Boolean'], fr: 'c' } },
      { input: { id: '11', op: { 'local.': false }, ty: 'Boolean', fr: 'c' } },
      { input: { id: '12', op: 'launch.', fr: 'c' } },
      { input: { id: '13', op: 'n', fr: 'c' } },
      { output: { id: '13', re: 10, ty: 'Integer', to: 'c' } },
      { input: { id: '14', op: { box: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '14', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it('where more than one path falls past it, or in a loop, the return ends the call there', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'elseGuard.': false }, ty: 'Boolean', fr: 'c' } },
      { input: { id: '2', op: 'n', fr: 'c' } },
      { output: { id: '2', re: 0, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: { 'elseGuard.': true }, ty: 'Boolean', fr: 'c' } },
      { input: { id: '4', op: { 'twoFall.': 1 }, ty: 'Integer', fr: 'c' } },
      { input: { id: '5', op: 'n', fr: 'c' } },
      { output: { id: '5', re: 11, ty: 'Integer', to: 'c' } },
      { input: { id: '6', op: { 'twoFall.': 3 }, ty: 'Integer', fr: 'c' } },
      { input: { id: '7', op: { 'inLoop.': 5 }, ty: 'Integer', fr: 'c' } },
      { input: { id: '8', op: 'n', fr: 'c' } },
      { output: { id: '8', re: 9, ty: 'Integer', to: 'c' } },
      { input: { id: '9', op: { 'lines.': 1 }, ty: 'Integer', fr: 'c' } },
      { input: { id: '10', op: 'n', fr: 'c' } },
      { output: { id: '10', re: 9, ty: 'Integer', to: 'c' } },
      { input: { id: '11', op: { 'lines.': 3 }, ty: 'Integer', fr: 'c' } },
      { input: { id: '12', op: 'n', fr: 'c' } },
      { output: { id: '12', re: 41, ty: 'Integer', to: 'c' } },
      { input: { id: '13', op: { 'ownLabel.': false }, ty: 'Boolean', fr: 'c' } },
      { input: { id: '14', op: 'n', fr: 'c' } },
      { output: { id: '14', re: 41, ty: 'Integer', to: 'c' } },
      { input: { id: '15', op: { 'ownLabel.': true }, ty: 'Boolean', fr: 'c' } },
      { input: { id: '16', op: { 'local2.': false }, ty: 'Boolean', fr: 'c' } },
      { input: { id: '17', op: 'n', fr: 'c' } },
      { output: { id: '17', re: 6, ty: 'Integer', to: 'c' } },
      { input: { id: '18', op: { 'local2.': true }, ty: 'Boolean', fr: 'c' } },
      { input: { id: '19', op: 'n', fr: 'c' } },
      { output: { id: '19', re: 22, ty: 'Integer', to: 'c' } },
      { input: { id: '20', op: { box2: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '20', re: 0, ty: 'Integer', to: 'c' } },
      { input: { id: '21', op: { box2: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '21', re: 11, ty: 'Integer', to: 'c' } },
    );
  });
});
