import { expectBehavior } from '../helpers.js';

// A lambda's captures are its call's: two calls of one function in flight at once, each
// capturing its own value in a lambda that waits on another actor per element, each reply
// its own. The second call's lambda starts while the first's waits on its first element, and
// the second ends first.

describe('a lambda captures its own call\'s values', () => {
  const script = `
    use Echo = "./echo" as {
      echo (Text) -> (Text)
    }
    @tagged = (k Text) -> {
      xs List[Text] = ["a", "b"]
      f = (x Text) -> {
        e Text = Echo.echo(x)
        "#{k}#{e}"
      }
      r List[Text] = List.map(xs, &f)
      return r
    }
    @each = (k Text) -> {
      f = (x Text) -> {
        e Text = Echo.echo(x)
        "#{k}#{e}"
      }
      a Text = f("a")
      b Text = f("b")
      return "#{a} #{b}"
    }
  `;

  it('given to a List function, while another call of its function runs', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['p'], 'tagged'], ty: 'Text', from: 'c' } },
      { output: expect.objectContaining({ id: '1', op: [['a'], 'echo'], to: './echo' }) },
      { input: { id: '2', op: [['q'], 'tagged'], ty: 'Text', from: 'c' } },
      { output: expect.objectContaining({ id: '2', op: [['a'], 'echo'], to: './echo' }) },
      { input: { id: '2', re: 'a', ty: 'Text', to: ':tagged:f' } },
      { output: expect.objectContaining({ id: '3', op: [['b'], 'echo'], to: './echo' }) },
      { input: { id: '3', re: 'b', ty: 'Text', to: ':tagged:f' } },
      { output: { id: '2', re: ['qa', 'qb'], ty: ['%t', 'List', ['Text', 'Text']], to: 'c' } },
      { input: { id: '1', re: 'a', ty: 'Text', to: ':tagged:f' } },
      { output: expect.objectContaining({ id: '4', op: [['b'], 'echo'], to: './echo' }) },
      { input: { id: '4', re: 'b', ty: 'Text', to: ':tagged:f' } },
      { output: { id: '1', re: ['pa', 'pb'], ty: ['%t', 'List', ['Text', 'Text']], to: 'c' } },
    );
  });

  it('called by its name, while another call of its function runs', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['p'], 'each'], ty: 'Text', from: 'c' } },
      { output: expect.objectContaining({ id: '1', op: [['a'], 'echo'], to: './echo' }) },
      { input: { id: '2', op: [['q'], 'each'], ty: 'Text', from: 'c' } },
      { output: expect.objectContaining({ id: '2', op: [['a'], 'echo'], to: './echo' }) },
      { input: { id: '2', re: 'a', ty: 'Text', to: ':each:f' } },
      { output: expect.objectContaining({ id: '3', op: [['b'], 'echo'], to: './echo' }) },
      { input: { id: '3', re: 'b', ty: 'Text', to: ':each:f' } },
      { output: { id: '2', re: 'qa qb', ty: 'Text', to: 'c' } },
      { input: { id: '1', re: 'a', ty: 'Text', to: ':each:f' } },
      { output: expect.objectContaining({ id: '4', op: [['b'], 'echo'], to: './echo' }) },
      { input: { id: '4', re: 'b', ty: 'Text', to: ':each:f' } },
      { output: { id: '1', re: 'pa pb', ty: 'Text', to: 'c' } },
    );
  });
});

// A lambda local replies what it captures as its own values go: a List in its wire form, a call on
// a captured actor's reply, a Float. Given to a map, it may reply a captured name, not its param.
describe('a lambda local replying what it captures', () => {
  const script = `
    Box = *{ @who = { return "box" } }
    @list = (n Integer) -> {
      xs List[Integer] = [n, 2]
      p = () -> { return xs }
      return p()
    }
    @actor = (n Integer) -> {
      b = Box()
      p = () -> { return b.who() }
      return p()
    }
    @passed = (n Integer) -> {
      ys List[Integer] = List.map([1, 2], (x Integer) -> { return n })
      zs List[Integer] = List.map([1, 2], (x Integer) -> n)
      return ys, zs
    }
    @float = (n Integer) -> {
      x Float = 1.5
      p = () -> { return x }
      y Float = 2
      return p(), y
    }
  `;

  it('a List, a call on an actor, a captured name given to a map, a Float', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[4], 'list'], ty: 'Integer', from: 'c' } },
      { output: { id: '1', re: [4, 2], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
      { input: { id: '2', op: [[4], 'actor'], ty: 'Integer', from: 'c' } },
      { output: { id: '2', re: 'box', ty: 'Text', to: 'c' } },
      { input: { id: '3', op: [[4], 'passed'], ty: 'Integer', from: 'c' } },
      { output: { id: '3', re: [[4, 4], [4, 4]], ty: [['%t', 'List', ['Integer', 'Integer']], ['%t', 'List', ['Integer', 'Integer']]], to: 'c' } },
      { input: { id: '4', op: [[4], 'float'], ty: 'Integer', from: 'c' } },
      { output: { id: '4', re: [1.5, 2], ty: ['Float', 'Float'], to: 'c' } },
    );
  });
});
