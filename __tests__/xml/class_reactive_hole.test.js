import { createActor } from '../helpers.js';

// A reactive hole in an element a class instance makes is the instance's closure, named
// by the instance's address: the host reads it there, and the instance answers. The
// element's \`$new\` is sent from the scope that makes it.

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
    }
    @build. = {
      b = Box("ready")
      el = b.make()
    }
  `;

  it('names the instance, which answers the host', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: 'a', op: 'build.', from: 'c' } },
        { output: { id: '1', op: [[{ children: ['#<:~Box:1:@0>'] }], '$new'], to: 'Scene:node', from: ':~Box:1:make' } },
        { input: { id: 's', op: '@0', to: ':~Box:1', from: 'Scene' } },
        { output: { id: 's', re: ['ready'], to: 'Scene', from: ':~Box:1' } },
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

  // The host's read of the hole is in an-element-s-value-is-its-address-on-every-target:
  // \`b as node\` needs the element's value.
  it('names the instance', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: 'a', op: 'build.', from: 'c' } },
        { output: { id: '1', op: [[{ children: ['[', '#<:~Box:1:@0>', ']'] }], '$new'], to: 'Scene:node', from: ':~Box:1' } },
      ],
    });
  });
});
