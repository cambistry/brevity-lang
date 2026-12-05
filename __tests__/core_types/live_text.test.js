import { createActor, compileSource } from '../helpers.js';

// A `""` literal or `=` fenced text with a `{{ }}` hole is live text (`&Text`): one hole makes
// the whole string live, and its `#{ }` parts are read once. It is a hole closure of its own,
// at the actor's level, which replays when a cell it reads changes. Written in an element's
// content or attribute, or named by an element's hole, the host subscribes to it; bound to a
// name, a read of the name as `Text` reads it once (notes/live-text-holes-2026-12-05.md).

const remotes = [{ path: 'Scene', service: { public: { node: [{ args: ['Anything'], re: [':node'], writes: false }] } } }];

describe('live text', () => {
  const script = String.raw`
    use :node = "Scene"
    n *Integer = 0
    label = "top {{ n }}"
    fenced =
    ===
    fenced {{ n }} \{{ not }}
    ===
    @read = {
      t Text = label
      return t
    }
    @local = {
      s = "local {{ n }} #{ 5 }"
      t Text = s
      return t
    }
    @fence = {
      t Text = fenced
      return t
    }
    @content = () -> <node>{{ label }}</node>
    @inline = () -> <node>{{ "n is {{ n }}" }}</node>
    @bump. = { n <- n + 1 }
  `;

  it('a name bound to it is a hole its subscribers hear replay', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: '1', op: '$sub', to: ':@0', from: 'c' } },
        { output: { id: '1', re: ['top 0'], ty: ['Text'], to: 'c', from: ':@0' } },
        { input: { id: '2', op: 'bump.', from: 'c' } },
        { output: { id: '1', re: ['top 1'], ty: ['Text'], to: 'c', from: ':@0' } },
      ],
    });
  });

  it('read as Text, it is read once', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: '1', op: 'bump.', from: 'c' } },
        { input: { id: '2', op: 'read', from: 'c' } },
        { output: { id: '2', re: ['top 1'], ty: ['Text'], to: 'c' } },
        { input: { id: '3', op: 'local', from: 'c' } },
        { output: { id: '3', re: ['local 1 5'], ty: ['Text'], to: 'c' } },
        { input: { id: '4', op: 'fence', from: 'c' } },
        { output: { id: '4', re: ['fenced 1 {{ not }}'], ty: ['Text'], to: 'c' } },
      ],
    });
  });

  it('an element\'s hole that names it replays', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: '1', op: 'content', from: 'c' } },
        { output: { id: '1', op: [[{ children: ['#<:content:@0>'] }], '$new'], ty: [[{ children: [['%f', { re: ['Text'], writes: false }]] }]], to: 'Scene:node', from: ':content' } },
        { input: { id: 's', op: '$sub', to: ':content:@0', from: 'Scene' } },
        { output: { id: 's', re: ['top 0'], ty: ['Text'], to: 'Scene', from: ':content:@0' } },
        { input: { id: '2', op: 'bump.', from: 'c' } },
        { output: { id: 's', re: ['top 1'], ty: ['Text'], to: 'Scene', from: ':content:@0' } },
      ],
    });
  });

  it('one written in an element\'s hole is that hole', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: '1', op: 'inline', from: 'c' } },
        { output: { id: '1', op: [[{ children: ['#<:inline:@0>'] }], '$new'], ty: [[{ children: [['%f', { re: ['Text'], writes: false }]] }]], to: 'Scene:node', from: ':inline' } },
        { input: { id: 's', op: '$sub', to: ':inline:@0', from: 'Scene' } },
        { output: { id: 's', re: ['n is 0'], ty: ['Text'], to: 'Scene', from: ':inline:@0' } },
      ],
    });
  });
});

describe('live text refuses', () => {
  it('a declared Text', () => {
    expect(() => compileSource(`
      n *Integer = 0
      @f = {
        t Text = "n={{ n }}"
        return t
      }
    `)).toThrow(/'t' is declared 'Text', and a string with a '\{\{ \}\}' hole is live text/);
  });

  it('a declared cell of Text', () => {
    expect(() => compileSource(`
      n *Integer = 0
      label *Text = "n={{ n }}"
    `)).toThrow(/'label' is declared '\*Text'/);
  });

  it('a function\'s param that takes a value', () => {
    expect(() => compileSource(`
      n *Integer = 0
      show = (t Text) -> { t }
      @go = { return show("n={{ n }}") }
    `)).toThrow(/is live text \('&Text'\): write it in an element's content or attribute, pass it to a '&Text' param/);
  });

  it('a function\'s & param of another type', () => {
    expect(() => compileSource(`
      n *Integer = 0
      show = (t &Integer) -> {
        r Integer = t
        return r
      }
      @go = { return show("n={{ n }}") }
    `)).toThrow(/is live text \('&Text'\), and 'show''s 't' is '&Integer'/);
  });

  it('a reply of a function that takes params', () => {
    expect(() => compileSource(`
      n *Integer = 0
      @f = (k Integer) -> "n={{ n }}"
    `)).toThrow(/'@f' replies a string with a '\{\{ \}\}' hole, which reads only its actor's state: it takes no params/);
  });

  it('a hole that reads a local', () => {
    expect(() => compileSource(`
      @f = (who Text) -> {
        s = "hi {{ who }}"
        t Text = s
        return t
      }
    `)).toThrow(/reads 'who', a name local to where it's written/);
  });

  it('a snapshot of a changing cell', () => {
    expect(() => compileSource(`
      n *Integer = 0
      label = "{{ n }} #{ n }"
    `)).toThrow(/a snapshot in a live string can't read a cell/);
  });

  it('an unclosed hole', () => {
    expect(() => compileSource(`
      label = "a {{ b"
    `)).toThrow(/Unterminated '\{\{' in a string literal/);
  });
});
