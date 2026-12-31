import { createActor } from '../helpers.js';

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
        { input: { id: '1', op: '$sub', to: ':@0', fr: 'c' } },
        { output: { id: '1', re: 'top 0', ty: 'Text', to: 'c', fr: ':@0' } },
        { input: { id: '2', op: 'bump.', fr: 'c' } },
        { output: { id: '1', re: 'top 1', ty: 'Text', to: 'c', fr: ':@0' } },
      ],
    });
  });

  it('read as Text, it is read once', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: '1', op: 'bump.', fr: 'c' } },
        { input: { id: '2', op: 'read', fr: 'c' } },
        { output: { id: '2', re: 'top 1', ty: 'Text', to: 'c' } },
        { input: { id: '3', op: 'local', fr: 'c' } },
        { output: { id: '3', re: 'local 1 5', ty: 'Text', to: 'c' } },
        { input: { id: '4', op: 'fence', fr: 'c' } },
        { output: { id: '4', re: 'fenced 1 {{ not }}', ty: 'Text', to: 'c' } },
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
        { output: { id: 's', re: 'top 0', ty: 'Text', to: 'Scene', fr: ':content:@0' } },
        { input: { id: '2', op: 'bump.', fr: 'c' } },
        { output: { id: 's', re: 'top 1', ty: 'Text', to: 'Scene', fr: ':content:@0' } },
      ],
    });
  });

  it('one written in an element\'s hole is its parts there: its text, and its hole', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: '1', op: 'inline', fr: 'c' } },
        { output: { id: '1', op: { $new: { children: ['n is ', '#<:inline:@0>'] } }, ty: { children: ['%t', 'List', ['Text', ['%f', { re: ['Text'], writes: false }]]] }, to: 'Scene:node', fr: ':inline' } },
        { input: { id: 's', op: '$sub', to: ':inline:@0', fr: 'Scene' } },
        { output: { id: 's', re: '0', ty: 'Text', to: 'Scene', fr: ':inline:@0' } },
      ],
    });
  });
});

