import { createActor } from '../helpers.js';

// Live text as a value (notes/live-text-holes-2026-12-05.md). A class's `&Text` param
// subscribes to a live string passed to it, written in place or by name. A function whose body
// is a live string replies its parts, made at each call: its text, and its holes' addresses,
// tagged by position (`Text`, `&Text`), which a caller can subscribe to; in its own actor a
// call of it is read once where it's read as `Text`. Text joined with live text is live.

const remotes = [{ path: 'Scene', service: { public: { node: [{ args: ['Anything'], re: [':node'], writes: false }] } } }];

describe('live text as a value', () => {
  const script = `
    use :node = "Scene"
    n *Integer = 0
    seen *Text = ""
    label = "top {{ n }}"
    joined = label + "!"
    Watcher = *(t &Text) -> {
      sub t, (v Text) -> { seen <- v }
    }
    @template = () -> "intro {{ n }}"
    @greet = (who Text) -> "hi #{ who }, n {{ n }}"
    @watch = {
      w = Watcher("n={{ n }}")
      return 1
    }
    @watchNamed = {
      w = Watcher(joined)
      return 1
    }
    @last = { seen }
    @read = {
      t Text = @template()
      j Text = joined
      l = "a {{ n }}" + "b"
      k Text = l
      return "#{ t }|#{ j }|#{ k }"
    }
    @content = () -> <node>{{ @template() }}</node>
    @bump. = { n <- n + 1 }
  `;

  it('a class\'s &Text param subscribes to one written in place', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: '1', op: 'watch', from: 'c' } },
        { output: { id: '1', re: [1], ty: ['Integer'], to: 'c' } },
        { input: { id: '2', op: 'last', from: 'c' } },
        { output: { id: '2', re: ['n=0'], ty: ['Text'], to: 'c' } },
        { input: { id: '3', op: 'bump.', from: 'c' } },
        { input: { id: '4', op: 'last', from: 'c' } },
        { output: { id: '4', re: ['n=1'], ty: ['Text'], to: 'c' } },
      ],
    });
  });

  it('and to one bound to a name, joined', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: '1', op: 'watchNamed', from: 'c' } },
        { output: { id: '1', re: [1], ty: ['Integer'], to: 'c' } },
        { input: { id: '2', op: 'bump.', from: 'c' } },
        { input: { id: '3', op: 'last', from: 'c' } },
        { output: { id: '3', re: ['top 1!'], ty: ['Text'], to: 'c' } },
      ],
    });
  });

  it('a function replies its parts, its text and its hole\'s address, and the hole replays to a subscriber', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: '1', op: 'template', from: 'c' } },
        { output: { id: '1', re: [['intro ', '#<:template:@0>']], ty: [['Text', '&Text']], to: 'c' } },
        { input: { id: 's', op: '$sub', to: ':template:@0', from: 'c' } },
        { output: { id: 's', re: ['0'], ty: ['Text'], to: 'c', from: ':template:@0' } },
        { input: { id: '2', op: 'bump.', from: 'c' } },
        { output: { id: 's', re: ['1'], ty: ['Text'], to: 'c', from: ':template:@0' } },
      ],
    });
  });

  it('a function that takes params replies its parts too: its text reads them, its hole doesn\'t', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: '1', op: [['ada'], 'greet'], ty: [['Text']], from: 'c' } },
        { output: { id: '1', re: [['hi ada, n ', '#<:greet:@0>']], ty: [['Text', '&Text']], to: 'c' } },
      ],
    });
  });

  it('read as Text, a call of it, a join and a joined name are read once', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: '1', op: 'read', from: 'c' } },
        { output: { id: '1', re: ['intro 0|top 0!|a 0b'], ty: ['Text'], to: 'c' } },
      ],
    });
  });

  it('an element\'s hole that calls it is its parts there: its text, and its hole', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: '1', op: 'content', from: 'c' } },
        { output: { id: '1', op: [[{ children: ['intro ', '#<:template:@0>'] }], '$new'], ty: [[{ children: ['Text', ['%f', { re: ['Text'], writes: false }]] }]], to: 'Scene:node', from: ':content' } },
      ],
    });
  });
});

// A function's `&Text` param takes live text as it takes a cell: the hole's address, granted for
// reads. Each read of the param is a `$get` to the hole, which answers with its value now.
describe('live text at a function\'s &Text param', () => {
  const script = `
    n *Integer = 0
    s *Text = "s0"
    label = "top {{ n }}"
    show = (t &Text) -> {
      a Text = t
      return a
    }
    @template = () -> "intro {{ n }}"
    @viaCell = { show(s) }
    @inPlace = { show("n={{ n }}") }
    @named = { show(label) }
    @replied = { show(@template()) }
    @bump. = { n <- n + 1 }
  `;

  it('reads a cell passed bare, and live text written in place, by name or replied', async () => {
    await createActor(script, {
      expects: [
        { input: { id: '1', op: 'viaCell', from: 'c' } },
        { output: { id: '1', re: ['s0'], ty: ['Text'], to: 'c' } },
        { input: { id: '2', op: 'inPlace', from: 'c' } },
        { output: { id: '2', re: ['n=0'], ty: ['Text'], to: 'c' } },
        { input: { id: '3', op: 'named', from: 'c' } },
        { output: { id: '3', re: ['top 0'], ty: ['Text'], to: 'c' } },
        { input: { id: '4', op: 'replied', from: 'c' } },
        { output: { id: '4', re: ['intro 0'], ty: ['Text'], to: 'c' } },
      ],
    });
  });

  it('called again after a write, reads the value then', async () => {
    await createActor(script, {
      expects: [
        { input: { id: '1', op: 'inPlace', from: 'c' } },
        { output: { id: '1', re: ['n=0'], ty: ['Text'], to: 'c' } },
        { input: { id: '2', op: 'bump.', from: 'c' } },
        { input: { id: '3', op: 'inPlace', from: 'c' } },
        { output: { id: '3', re: ['n=1'], ty: ['Text'], to: 'c' } },
        { input: { id: '4', op: 'named', from: 'c' } },
        { output: { id: '4', re: ['top 1'], ty: ['Text'], to: 'c' } },
      ],
    });
  });
});
