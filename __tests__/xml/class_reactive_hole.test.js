import { createActor } from '../helpers.js';

// A reactive hole in an element a class instance makes is the instance's closure, at its
// address under the instance's (`:~Box:1:make:@0`, a lambda of `make`'s): the host reads
// it there, and the instance answers. The element's \`$new\` is sent from the scope that
// makes it, and the element's value is the address its reply names.

const HOST = {
  public: {
    node: [{ args: ['Anything'], re: ['Anything'], writes: false }],
  },
};
const remotes = [{ path: 'Scene', service: HOST }];

describe('a reactive hole in an element a class instance\'s function makes', () => {
  const script = `
    use :node = "Scene"
    Box = *(initial Text) {
      text *Text = initial
      @make = () -> <node>{{ text }}</node>
      @shout = () -> <node>{{ text + "!" }}</node>
    }
    @build. = {
      b = Box("ready")
      el = b.make()
    }
    @both. = {
      b = Box("ready")
      el = b.make()
      loud = b.shout()
    }
    @made = {
      b = Box("ready")
      el = b.make()
      return el
    }
  `;

  it('names the instance, which answers the host', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: 'a', op: 'build.', from: 'c' } },
        { output: { id: '1', op: [[{ children: ['#<:~Box:1:make:@0>'] }], '$new'], to: 'Scene:node', from: ':~Box:1:make' } },
        { input: { id: 's', op: '@0', to: ':~Box:1:make:@0', from: 'Scene' } },
        { output: { id: 's', re: ['ready'], ty: ['Text'], to: 'Scene', from: ':~Box:1:make:@0' } },
      ],
    });
  });

  it('each function\'s hole is its own, at its address', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: 'a', op: 'both.', from: 'c' } },
        { output: { id: '1', op: [[{ children: ['#<:~Box:1:make:@0>'] }], '$new'], to: 'Scene:node', from: ':~Box:1:make' } },
        { input: { id: '1', re: ['#<Scene:node:1>'], to: ':~Box:1:make', from: 'Scene:node' } },
        { output: { id: '2', op: [[{ children: ['#<:~Box:1:shout:@0>'] }], '$new'], to: 'Scene:node', from: ':~Box:1:shout' } },
        { input: { id: 's', op: '@0', to: ':~Box:1:shout:@0', from: 'Scene' } },
        { output: { id: 's', re: ['ready!'], ty: ['Text'], to: 'Scene', from: ':~Box:1:shout:@0' } },
        { input: { id: 't', op: '@0', to: ':~Box:1:make:@0', from: 'Scene' } },
        { output: { id: 't', re: ['ready'], ty: ['Text'], to: 'Scene', from: ':~Box:1:make:@0' } },
      ],
    });
  });

  it('the element\'s value is the address its $new\'s reply names', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: 'a', op: 'made', from: 'c' } },
        { output: { id: '1', op: [[{ children: ['#<:~Box:1:make:@0>'] }], '$new'], to: 'Scene:node', from: ':~Box:1:make' } },
        { input: { id: '1', re: ['#<Scene:node:1>'], to: ':~Box:1:make', from: 'Scene:node' } },
        { output: { id: 'a', re: ['#<Scene:node:1>'], to: 'c' } },
      ],
    });
  });
});

describe('a reactive hole in a class instance\'s element projection', () => {
  const script = `
    use :node = "Scene"
    Box = *(initial Text) {
      text *Text = initial
      as node = () -> <node>[{{ text }}]</node>
    }
    @build. = {
      b = Box("ready")
      shown = b as node
    }
  `;

  it('names the instance, which answers the host', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: 'a', op: 'build.', from: 'c' } },
        { output: { id: '1', op: [[{ children: ['[', '#<:~Box:1:@0>', ']'] }], '$new'], to: 'Scene:node', from: ':~Box:1' } },
        { input: { id: '1', re: ['#<Scene:node:1>'], to: ':~Box:1', from: 'Scene:node' } },
        { input: { id: 's', op: '@0', to: ':~Box:1:@0', from: 'Scene' } },
        { output: { id: 's', re: ['ready'], ty: ['Text'], to: 'Scene', from: ':~Box:1:@0' } },
      ],
    });
  });
});
