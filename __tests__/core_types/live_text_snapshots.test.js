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

// A string made by a function is made at each call, and each is its own value: its `#{ }` text
// fixed as it was made, its `{{ }}` live. Making another doesn't touch it.
describe('a live string made by a function, at each call', () => {
  const script = `
    count *Integer = 1
    seenA *Text = ""
    seenB *Text = ""
    greet = () -> "#{ count } then {{ count }}"
    WatchA = *(t &Text) -> {
      sub t, (v Text) -> { seenA <- v }
    }
    WatchB = *(t &Text) -> {
      sub t, (v Text) -> { seenB <- v }
    }
    @makeA = {
      w = WatchA(greet())
      return 1
    }
    @makeB = {
      w = WatchB(greet())
      return 1
    }
    @seen = { "#{ seenA }|#{ seenB }" }
    @set. = (n Integer) -> { count <- n }
  `;

  it('keeps its own fixed part, each holder hearing its own', async () => {
    await createActor(script, {
      expects: [
        { input: { id: '1', op: 'makeA', from: 'c' } },
        { output: { id: '1', re: [1], ty: ['Integer'], to: 'c' } },
        { input: { id: '2', op: 'seen', from: 'c' } },
        { output: { id: '2', re: ['1 then 1|'], ty: ['Text'], to: 'c' } },
        { input: { id: '3', op: [[2], 'set.'], ty: [['Integer']], from: 'c' } },
        { input: { id: '4', op: 'seen', from: 'c' } },
        { output: { id: '4', re: ['1 then 2|'], ty: ['Text'], to: 'c' } },
        { input: { id: '5', op: 'makeB', from: 'c' } },
        { output: { id: '5', re: [1], ty: ['Integer'], to: 'c' } },
        { input: { id: '6', op: 'seen', from: 'c' } },
        { output: { id: '6', re: ['1 then 2|2 then 2'], ty: ['Text'], to: 'c' } },
        { input: { id: '7', op: [[3], 'set.'], ty: [['Integer']], from: 'c' } },
        { input: { id: '8', op: 'seen', from: 'c' } },
        { output: { id: '8', re: ['1 then 3|2 then 3'], ty: ['Text'], to: 'c' } },
      ],
    });
  });
});
