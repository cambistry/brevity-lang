import { expectBehavior } from '../helpers.js';

// A name declared without a value (`x Integer`) and assigned after is the one-line form at its
// assignment (`x Integer = 42`): its value checked against its type, assigned on every path
// before any read. An `if` assigning it as each branch's last statement is its value. A later
// assignment is a rebind, held to its type; a file is an actor scope, with the same rule.
describe('a split declaration', () => {
  const script = `
    term Point(x: Integer, y: Integer)
    start Integer
    start = 40
    count Integer
    count = 1
    count = 2
    xs = [1]
    @xsNow = { return xs }
    xs = [2, 3]
    @countNow = { return count }
    hits = 1
    hits = hits + 1
    @mNow = { return hits }
    tally Integer
    tally = 1
    tally = tally + 1
    @kNow = { return tally }
    pairAt = () -> (1, "a")
    pn Integer
    pn, pt = pairAt()
    @pnNow = { return pn, pt }
    flag = true
    zz Text
    if (flag) {
      zz = "a"
    } else {
      zz = "b"
    }
    @zzNow = { return zz }
    @twice = () -> {
      x Integer
      x = 1
      x = x + 1
      return x
    }
    @rebranched = (c Boolean) -> {
      z Text
      if (c) {
        z = "a"
      } else {
        z = "b"
      }
      z = z + "!"
      return z
    }
    @plain = () -> {
      x Integer
      x = 2
      return start + x
    }
    @point = () -> {
      p Point
      p = Point(x: 1, y: 2)
      return p.x
    }
    @branches = (c Boolean) -> {
      z Text
      if (c) {
        t = "a"
        z = t + "!"
      } else {
        z = "b"
      }
      return z
    }
    @chain = (n Integer) -> {
      k Text
      if (n > 1) {
        k = "many"
      } else if (n == 1) {
        k = "one"
      } else {
        k = "none"
      }
      return k
    }
    pair = () -> (3, "c")
    @parts = () -> {
      n Integer
      n, t = pair()
      return n + 1, t
    }
    @lambda = (n Integer) -> {
      f = (m Integer) -> {
        y Integer
        y = m * 2
        return y
      }
      return f(n)
    }
    K = () -> *{
      a Integer
      a = 1
      a = a + 1
      @get = { return a }
    }
    Kc = K ^ () -> *{
      @more = {
        m Integer = a + 100
        return m
      }
    }
    @inherited = {
      kc = Kc()
      return kc.get(), kc.more()
    }
  `;

  it('assigned after, its value is typed as declared', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'plain', fr: 'c' } },
      { output: { id: '1', re: 42, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'point', fr: 'c' } },
      { output: { id: '2', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: { lambda: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: 8, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'parts', fr: 'c' } },
      { output: { id: '4', re: [4, 'c'], ty: ['Integer', 'Text'], to: 'c' } },
    );
  });

  it('assigned again, it\'s rebound: in a body, at file level, after an if assigning it, and a subclass inherits every line', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'twice', fr: 'c' } },
      { output: { id: '1', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'countNow', fr: 'c' } },
      { output: { id: '2', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'xsNow', fr: 'c' } },
      { output: { id: '3', re: [2, 3], ty: ['=t', 'List', ['Integer', 'Integer']], to: 'c' } },
      { input: { id: '4', op: { rebranched: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '4', re: 'b!', ty: 'Text', to: 'c' } },
      { input: { id: '5', op: 'inherited', fr: 'c' } },
      { output: { id: '5', re: [2, 102], ty: ['Integer', 'Integer'], to: 'c' } },
    );
  });

  it('at file level: a rebind reading the name, plain and split; a destructure; both branches of an if', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'mNow', fr: 'c' } },
      { output: { id: '1', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'kNow', fr: 'c' } },
      { output: { id: '2', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'pnNow', fr: 'c' } },
      { output: { id: '3', re: [1, 'a'], ty: ['Integer', 'Text'], to: 'c' } },
      { input: { id: '4', op: 'zzNow', fr: 'c' } },
      { output: { id: '4', re: 'a', ty: 'Text', to: 'c' } },
    );
  });

  it('assigned as each branch\'s last statement, the if is its value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { branches: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '1', re: 'a!', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: { branches: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '2', re: 'b', ty: 'Text', to: 'c' } },
      { input: { id: '3', op: { chain: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: 'one', ty: 'Text', to: 'c' } },
      { input: { id: '4', op: { chain: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '4', re: 'none', ty: 'Text', to: 'c' } },
    );
  });
});
