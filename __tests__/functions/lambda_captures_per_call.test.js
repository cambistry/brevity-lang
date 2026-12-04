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
      { input: { id: '1', op: [['p'], 'tagged'], ty: [['Text']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', op: [['a'], 'echo'], to: './echo' }) },
      { input: { id: '2', op: [['q'], 'tagged'], ty: [['Text']], from: 'c' } },
      { output: expect.objectContaining({ id: '2', op: [['a'], 'echo'], to: './echo' }) },
      { input: { id: '2', re: ['a'], ty: ['Text'], to: ':tagged:f' } },
      { output: expect.objectContaining({ id: '3', op: [['b'], 'echo'], to: './echo' }) },
      { input: { id: '3', re: ['b'], ty: ['Text'], to: ':tagged:f' } },
      { output: { id: '2', re: [['qa', 'qb']], ty: [['%t', 'List', ['Text']]], to: 'c' } },
      { input: { id: '1', re: ['a'], ty: ['Text'], to: ':tagged:f' } },
      { output: expect.objectContaining({ id: '4', op: [['b'], 'echo'], to: './echo' }) },
      { input: { id: '4', re: ['b'], ty: ['Text'], to: ':tagged:f' } },
      { output: { id: '1', re: [['pa', 'pb']], ty: [['%t', 'List', ['Text']]], to: 'c' } },
    );
  });

  it('called by its name, while another call of its function runs', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['p'], 'each'], ty: [['Text']], from: 'c' } },
      { output: expect.objectContaining({ id: '1', op: [['a'], 'echo'], to: './echo' }) },
      { input: { id: '2', op: [['q'], 'each'], ty: [['Text']], from: 'c' } },
      { output: expect.objectContaining({ id: '2', op: [['a'], 'echo'], to: './echo' }) },
      { input: { id: '2', re: ['a'], ty: ['Text'], to: ':each:f' } },
      { output: expect.objectContaining({ id: '3', op: [['b'], 'echo'], to: './echo' }) },
      { input: { id: '3', re: ['b'], ty: ['Text'], to: ':each:f' } },
      { output: { id: '2', re: ['qa qb'], ty: ['Text'], to: 'c' } },
      { input: { id: '1', re: ['a'], ty: ['Text'], to: ':each:f' } },
      { output: expect.objectContaining({ id: '4', op: [['b'], 'echo'], to: './echo' }) },
      { input: { id: '4', re: ['b'], ty: ['Text'], to: ':each:f' } },
      { output: { id: '1', re: ['pa pb'], ty: ['Text'], to: 'c' } },
    );
  });
});
