import { expectBehavior, compileSource } from '../helpers.js';

// A service's function as a value is `&Svc.foo`: the `&` takes the whole path
// (notes/zero-arity-calls-2026-11-06.md). Called through the value, or given to a List
// function, it calls the service's function with the args it's given.
describe('a service\'s function as a value', () => {
  const script = `
    use Echo = "./echo" as {
      echo (Text) -> (Text)
    }
    @all = () -> {
      r List[Text] = List.map(["a", "b"], &Echo.echo)
      return r
    }
    @held = () -> {
      f = &Echo.echo
      e Text = f("c")
      return e
    }
    @written = () -> {
      f = (x Text) -> Echo.echo(x)
      e Text = f("d")
      return e
    }
  `;

  it('given to a List function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'all', from: 'c' } },
      { output: expect.objectContaining({ id: '1', op: [['a'], 'echo'], to: './echo' }) },
      { input: { id: '1', re: ['A'], ty: ['Text'], to: ':all:@0' } },
      { output: expect.objectContaining({ id: '2', op: [['b'], 'echo'], to: './echo' }) },
      { input: { id: '2', re: ['B'], ty: ['Text'], to: ':all:@0' } },
      { output: { id: '1', re: [['A', 'B']], ty: [['%t', 'List', ['Text']]], to: 'c' } },
    );
  });

  it('held, and called through', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'held', from: 'c' } },
      { output: expect.objectContaining({ id: '1', op: [['c'], 'echo'], to: './echo' }) },
      { input: { id: '1', re: ['C'], ty: ['Text'], to: ':held:f' } },
      { output: { id: '1', re: ['C'], ty: ['Text'], to: 'c' } },
    );
  });

  it('as a lambda written to call it does', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'written', from: 'c' } },
      { output: expect.objectContaining({ id: '1', op: [['d'], 'echo'], to: './echo' }) },
      { input: { id: '1', re: ['D'], ty: ['Text'], to: ':written:f' } },
      { output: { id: '1', re: ['D'], ty: ['Text'], to: 'c' } },
    );
  });
});

describe('a service\'s function as a value — compile errors', () => {
  it('names a function of a service', () => {
    expect(() => compileSource(`
      use Echo = "./echo" as { echo (Text) -> (Text) }
      @f = () -> { g = &Echo.shout; return 1 }
    `)).toThrow("'&Echo.shout': a member's function is a service's ('&Svc.foo'), and 'Echo' has no function 'shout'");
  });

  it('the & takes the whole path, so svc.&foo is no form', () => {
    expect(() => compileSource(`
      use Echo = "./echo" as { echo (Text) -> (Text) }
      @f = () -> { g = Echo.&echo; return 1 }
    `)).toThrow();
  });
});
