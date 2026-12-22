import { createActor, compileSource } from '../helpers.js';

// A quoted attribute value is XML text, as element content is. A `{{ }}` hole makes the value
// live text: its parts, in order, as an element's children are, its text (with each `#{ }`
// read as the element is made) and each hole, a closure the host reads and that replays when a
// cell it reads changes. One hole and nothing else is that hole. Without a hole, its `#{ }`
// splices are read once, as the element is made, into a plain string.

const HOST = {
  public: {
    node: [{ args: ['Anything'], re: [':node'], writes: false }],
  },
};
const remotes = [{ path: 'Scene', service: HOST }];

describe('a hole in a quoted attribute value', () => {
  const script = `
    use :node = "Scene"
    color *Text = "red"
    size = "big"
    @live = () -> <node class="box {{ color }} #{ size }"></node>
    @snapshot = () -> <node title="a #{ size } one" id="n1"></node>
    @escaped = () -> <node title="\\{{ not }} a hole"></node>
    @braced = () -> <node title="{{ "}}" + color }}"></node>
    @kept = () -> <node title="{{ color }} was #{ color }"></node>
    @paint. = (c: Text) -> { color <- c }
  `;

  it('makes the value its parts, its hole replaying on a change', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: 'a', op: 'live', fr: 'c' } },
        { output: { id: '1', op: { $new: { children: [], class: ['box ', '#<:live:@0>', ' big'] } }, ty: { children: ['%t', 'List'], class: ['%t', 'List', ['Text', ['%f', { re: ['Text'], writes: false }], 'Text']] }, to: 'Scene:node', fr: ':live' } },
        { input: { id: 's', op: '$sub', to: ':live:@0', fr: 'Scene' } },
        { output: { id: 's', re: 'red', ty: 'Text', to: 'Scene', fr: ':live:@0' } },
        { input: { id: 'p', op: { 'paint.': { c: 'blue' } }, ty: { c: 'Text' }, fr: 'c' } },
        { output: { id: 's', re: 'blue', ty: 'Text', to: 'Scene', fr: ':live:@0' } },
      ],
    });
  });

  it('splices a value without a hole once, as plain text', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: 'a', op: 'snapshot', fr: 'c' } },
        { output: { id: '1', op: { $new: { children: [], title: 'a big one', id: 'n1' } }, ty: { children: ['%t', 'List'], title: 'Text', id: 'Text' }, to: 'Scene:node', fr: ':snapshot' } },
      ],
    });
  });

  it('takes an escaped brace as text', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: 'a', op: 'escaped', fr: 'c' } },
        { output: { id: '1', op: { $new: { children: [], title: '{{ not }} a hole' } }, ty: { children: ['%t', 'List'], title: 'Text' }, to: 'Scene:node', fr: ':escaped' } },
      ],
    });
  });

  it('reads a string in a hole as a string', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: 'a', op: 'braced', fr: 'c' } },
        { output: { id: '1', op: { $new: { children: [], title: '#<:braced:@0>' } }, ty: { children: ['%t', 'List'], title: ['%f', { re: ['Text'], writes: false }] }, to: 'Scene:node', fr: ':braced' } },
        { input: { id: 's', op: '@0', to: ':braced:@0', fr: 'Scene' } },
        { output: { id: 's', re: '}}red', ty: 'Text', to: 'Scene', fr: ':braced:@0' } },
      ],
    });
  });

  it('keeps a splice of a cell in a live value as it was when the element was made', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: 'a', op: 'kept', fr: 'c' } },
        { output: { id: '1', op: { $new: { children: [], title: ['#<:kept:@0>', ' was red'] } }, ty: { children: ['%t', 'List'], title: ['%t', 'List', [['%f', { re: ['Text'], writes: false }], 'Text']] }, to: 'Scene:node', fr: ':kept' } },
        { input: { id: 's', op: '$sub', to: ':kept:@0', fr: 'Scene' } },
        { output: { id: 's', re: 'red', ty: 'Text', to: 'Scene', fr: ':kept:@0' } },
        { input: { id: 'p', op: { 'paint.': { c: 'blue' } }, ty: { c: 'Text' }, fr: 'c' } },
        { output: { id: 's', re: 'blue', ty: 'Text', to: 'Scene', fr: ':kept:@0' } },
      ],
    });
  });
});

describe('a quoted attribute value refuses', () => {
  it('an unclosed hole', () => {
    expect(() => compileSource(`
      use :node = "Scene"
      @make = () -> <node title="a {{ b"></node>
    `, { remotes })).toThrow(/Unterminated '\{\{'/);
  });

  it('a hole in a handler', () => {
    expect(() => compileSource(`
      use :node = "Scene"
      color *Text = "red"
      @make = () -> <node onclick="{{ color }}"></node>
    `, { remotes })).toThrow(/takes a handler/);
  });
});
