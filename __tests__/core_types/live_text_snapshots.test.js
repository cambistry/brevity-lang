import { createActor } from '../helpers.js';

// A `#{ }` in a live string is read once, as the string is made, even when it reads a cell that
// changes: the string keeps what it read, and its `{{ }}` holes stay live. Made again, it reads
// again. A name bound at the actor's level is made as the actor starts.
// notes/live-text-holes-2026-12-05.md.

const remotes = [{ path: 'Scene', service: { public: { node: [{ args: ['Anything'], re: [':node'], writes: false }] } } }];

describe('a snapshot of a changing cell in live text', () => {
  const script = `
    use :node = "Scene"
    x *Integer = 1
    n *Integer = 0
    seen *Text = ""
    label = "x was #{ x }, n {{ n }}"
    Watcher = *(t &Text) -> {
      sub t, (v Text) -> { seen <- v }
    }
    @template = () -> "t: x #{ x }, n {{ n }}"
    @watch = {
      w = Watcher("x #{ x }, n {{ n }}")
      return 1
    }
    show = (t &Text) -> {
      a Text = t
      return a
    }
    @named = { show(label) }
    @replied = {
      r Text = @template()
      return r
    }
    @last = { seen }
    @bump. = { n <- n + 1 }
    @setX. = { x <- 5 }
  `;

  it('written in place: the snapshot stays as a hole changes; made again, it reads again', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: '1', op: 'watch', from: 'c' } },
        { output: { id: '1', re: [1], ty: ['Integer'], to: 'c' } },
        { input: { id: '2', op: 'last', from: 'c' } },
        { output: { id: '2', re: ['x 1, n 0'], ty: ['Text'], to: 'c' } },
        { input: { id: '3', op: 'setX.', from: 'c' } },
        { input: { id: '4', op: 'bump.', from: 'c' } },
        { input: { id: '5', op: 'last', from: 'c' } },
        { output: { id: '5', re: ['x 1, n 1'], ty: ['Text'], to: 'c' } },
        { input: { id: '6', op: 'watch', from: 'c' } },
        { output: { id: '6', re: [1], ty: ['Integer'], to: 'c' } },
        { input: { id: '7', op: 'last', from: 'c' } },
        { output: { id: '7', re: ['x 5, n 1'], ty: ['Text'], to: 'c' } },
      ],
    });
  });

  it('bound at the actor\'s level, as it starts; replied by a function, at each call', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: '1', op: 'named', from: 'c' } },
        { output: { id: '1', re: ['x was 1, n 0'], ty: ['Text'], to: 'c' } },
        { input: { id: '2', op: 'replied', from: 'c' } },
        { output: { id: '2', re: ['t: x 1, n 0'], ty: ['Text'], to: 'c' } },
        { input: { id: '3', op: 'setX.', from: 'c' } },
        { input: { id: '4', op: 'bump.', from: 'c' } },
        { input: { id: '5', op: 'named', from: 'c' } },
        { output: { id: '5', re: ['x was 1, n 1'], ty: ['Text'], to: 'c' } },
        { input: { id: '6', op: 'replied', from: 'c' } },
        { output: { id: '6', re: ['t: x 5, n 1'], ty: ['Text'], to: 'c' } },
      ],
    });
  });
});
