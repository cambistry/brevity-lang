import { createActor } from '../helpers.js';

// A slot's `over` at the file's level is a lambda there (`:@0`), and a `{{ }}` hole in its function
// is a lambda inside that one (`:@0:@0:@0`), each element the function makes holding it
// (src/fn_arms.js: a hole is named where the walk reaches it, inside another hole's body too).

const remotes = [{ path: 'Scene', service: { public: {
  node: [{ args: ['Anything'], re: [':node'], writes: false }],
  'show!': [{ args: [':node'], re: [':*'], writes: true }],
} } }];

describe('a hole in a file-level slot\'s over', () => {
  const script = `
    use :node = "Scene"
    n *Integer = 3
    xs *List[Integer] = [1, 2]
    el = <node>{ over(xs) (x Integer) -> <node>{{ n }}</node> }</node>
    @bump. = { n <- n + 1 }
  `;

  it('each element holds the hole, which replays on the cell\'s write', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: { $new: { children: ['#<:@0>'] } }, ty: { children: [['%f', { re: [['%t', 'List', ['Scene:node']]], writes: false }]] }, to: 'Scene:node' } },
        { input: { id: '1', re: '#<Scene:node:1>', ty: 'Scene:node', fr: 'Scene:node' } },
        { input: { id: 's', op: '$sub', to: ':@0', fr: 'Scene' } },
        { output: { id: '2', op: { $new: { children: ['#<:@0:@0:@0>'] } }, ty: { children: [['%f', { re: ['Integer'], writes: false }]] }, to: 'Scene:node', fr: ':@0:@0' } },
        { input: { id: '2', re: '#<Scene:node:2>', ty: 'Scene:node', to: ':@0:@0', fr: 'Scene:node' } },
        { output: { id: '3', op: { $new: { children: ['#<:@0:@0:@0>'] } }, ty: { children: [['%f', { re: ['Integer'], writes: false }]] }, to: 'Scene:node', fr: ':@0:@0' } },
        { input: { id: '3', re: '#<Scene:node:3>', ty: 'Scene:node', to: ':@0:@0', fr: 'Scene:node' } },
        { output: { id: 's', re: ['#<Scene:node:2>', '#<Scene:node:3>'], ty: ['%t', 'List', ['Scene:node', 'Scene:node']], to: 'Scene', fr: ':@0' } },
        { input: { id: 'h', op: '$sub', to: ':@0:@0:@0', fr: 'Scene' } },
        { output: { id: 'h', re: 3, ty: 'Integer', to: 'Scene', fr: ':@0:@0:@0' } },
        { input: { id: '1', op: 'bump.', fr: 'c' } },
        { output: { id: 'h', re: 4, ty: 'Integer', to: 'Scene', fr: ':@0:@0:@0' } },
      ],
    });
  });
});

describe('a file-level call given a function\'s element', () => {
  const script = `
    use Scene
    use :node = "Scene"
    bar = () -> <node>x</node>
    Scene.show!(bar())
    @g = { return 1 }
  `;

  it('makes the element, then sends it', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: { $new: { children: ['x'] } }, ty: { children: ['Text'] }, to: 'Scene:node', fr: ':~bar' } },
        { input: { id: '1', re: '#<Scene:node:1>', ty: 'Scene:node', to: ':~bar', fr: 'Scene:node' } },
        { output: { id: '2', op: { 'show!': '#<Scene:node:1>' }, ty: 'Scene:node', to: 'Scene' } },
        { input: { id: '2', re: '#<Scene>', ty: '*', fr: 'Scene' } },
        { input: { id: 'g', op: 'g', fr: 'c' } },
        { output: { id: 'g', re: 1, ty: 'Integer', to: 'c' } },
      ],
    });
  });
});
