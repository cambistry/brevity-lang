import { createActor, compileSource } from '../helpers.js';

// A published derived cell: `@label = "Count: {{ n }}"`, or `@label &Text = …`, is live text
// published under its name (notes/live-text-holes-2026-12-05.md). It answers a read with its
// text now, and its subscribers hear it again each time a cell it reads changes, with no DOM
// involved.

const remotes = [{ path: 'Scene', service: { public: { node: [{ args: ['Anything'], re: [':node'], writes: false }] } } }];

describe('a published derived cell', () => {
  const script = `
    use :node = "Scene"
    n *Integer = 0
    seen *Text = ""
    @label = "Count: {{ n }}"
    @typed &Text = "Typed: {{ n }}"
    @loud = @label + "!"
    Watcher = (t &Text) -> *{
      sub t, (v Text) -> { seen <- v }
    }
    @read = {
      t Text = @label
      return t
    }
    @watch = {
      w = Watcher(@loud)
      return 1
    }
    @last = { seen }
    @content = () -> <node>{{ @typed }}</node>
    @bump. = { n <- n + 1 }
  `;

  it('answers a read with its text now', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: '1', op: 'label', fr: 'c' } },
        { output: { id: '1', re: 'Count: 0', ty: 'Text', to: 'c' } },
        { input: { id: '2', op: 'bump.', fr: 'c' } },
        { input: { id: '3', op: 'read', fr: 'c' } },
        { output: { id: '3', re: 'Count: 1', ty: 'Text', to: 'c' } },
      ],
    });
  });

  it('its subscribers hear each change', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: 's', op: '$sub', to: ':typed', fr: 'c' } },
        { output: { id: 's', re: 'Typed: 0', ty: 'Text', to: 'c', fr: ':typed' } },
        { input: { id: '1', op: 'bump.', fr: 'c' } },
        { output: { id: 's', re: 'Typed: 1', ty: 'Text', to: 'c', fr: ':typed' } },
      ],
    });
  });

  it('a class\'s &Text param subscribes to one, joined', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: '1', op: 'watch', fr: 'c' } },
        { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
        { input: { id: '2', op: 'bump.', fr: 'c' } },
        { input: { id: '3', op: 'last', fr: 'c' } },
        { output: { id: '3', re: 'Count: 1!', ty: 'Text', to: 'c' } },
      ],
    });
  });

  it('an element\'s hole that names it replays', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: '1', op: 'content', fr: 'c' } },
        { output: { id: '1', op: { $new: { children: '#<:content:@0>' } }, ty: { children: ['%t', 'List', ['%f', { re: ['Text'], writes: false }]] }, to: 'Scene:node', fr: ':content' } },
        { input: { id: 's', op: '$sub', to: ':content:@0', fr: 'Scene' } },
        { output: { id: 's', re: 'Typed: 0', ty: 'Text', to: 'Scene', fr: ':content:@0' } },
        { input: { id: '2', op: 'bump.', fr: 'c' } },
        { output: { id: 's', re: 'Typed: 1', ty: 'Text', to: 'Scene', fr: ':content:@0' } },
      ],
    });
  });
});

describe('a published derived cell refuses', () => {
  it('a cell of Text', () => {
    expect(() => compileSource(`
      n *Integer = 0
      @label *Text = "n={{ n }}"
    `)).toThrow(/'label' is declared '\*Text', and a string with a '\{\{ \}\}' hole is live text/);
  });

  it('a declared Text', () => {
    expect(() => compileSource(`
      n *Integer = 0
      @label Text = "n={{ n }}"
    `)).toThrow();
  });

  it('&Text with no hole', () => {
    expect(() => compileSource(`
      @label &Text = "plain"
    `)).toThrow(/a published '&' cell is live text, a string with a '\{\{ \}\}' hole/);
  });
});
