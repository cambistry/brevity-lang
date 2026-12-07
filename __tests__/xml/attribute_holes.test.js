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
        { input: { id: 'a', op: 'live', from: 'c' } },
        { output: { id: '1', op: [[{ children: [], class: ['box ', '#<:live:@0>', ' big'] }], '$new'], ty: [[{ children: [], class: ['Text', ['%f', { re: ['Text'], writes: false }], 'Text'] }]], to: 'Scene:node', from: ':live' } },
        { input: { id: 's', op: '$sub', to: ':live:@0', from: 'Scene' } },
        { output: { id: 's', re: ['red'], ty: ['Text'], to: 'Scene', from: ':live:@0' } },
        { input: { id: 'p', op: [[{ c: 'blue' }], 'paint.'], ty: [[{ c: 'Text' }]], from: 'c' } },
        { output: { id: 's', re: ['blue'], ty: ['Text'], to: 'Scene', from: ':live:@0' } },
      ],
    });
  });

  it('splices a value without a hole once, as plain text', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: 'a', op: 'snapshot', from: 'c' } },
        { output: { id: '1', op: [[{ children: [], title: 'a big one', id: 'n1' }], '$new'], ty: [[{ children: [], title: 'Text', id: 'Text' }]], to: 'Scene:node', from: ':snapshot' } },
      ],
    });
  });

  it('takes an escaped brace as text', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: 'a', op: 'escaped', from: 'c' } },
        { output: { id: '1', op: [[{ children: [], title: '{{ not }} a hole' }], '$new'], ty: [[{ children: [], title: 'Text' }]], to: 'Scene:node', from: ':escaped' } },
      ],
    });
  });

  it('reads a string in a hole as a string', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: 'a', op: 'braced', from: 'c' } },
        { output: { id: '1', op: [[{ children: [], title: '#<:braced:@0>' }], '$new'], ty: [[{ children: [], title: ['%f', { re: ['Text'], writes: false }] }]], to: 'Scene:node', from: ':braced' } },
        { input: { id: 's', op: '@0', to: ':braced:@0', from: 'Scene' } },
        { output: { id: 's', re: ['}}red'], ty: ['Text'], to: 'Scene', from: ':braced:@0' } },
      ],
    });
  });

  it('keeps a splice of a cell in a live value as it was when the element was made', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: 'a', op: 'kept', from: 'c' } },
        { output: { id: '1', op: [[{ children: [], title: ['#<:kept:@0>', ' was red'] }], '$new'], ty: [[{ children: [], title: [['%f', { re: ['Text'], writes: false }], 'Text'] }]], to: 'Scene:node', from: ':kept' } },
        { input: { id: 's', op: '$sub', to: ':kept:@0', from: 'Scene' } },
        { output: { id: 's', re: ['red'], ty: ['Text'], to: 'Scene', from: ':kept:@0' } },
        { input: { id: 'p', op: [[{ c: 'blue' }], 'paint.'], ty: [[{ c: 'Text' }]], from: 'c' } },
        { output: { id: 's', re: ['blue'], ty: ['Text'], to: 'Scene', from: ':kept:@0' } },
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
