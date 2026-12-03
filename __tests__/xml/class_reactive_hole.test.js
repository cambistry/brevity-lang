import { createActor } from '../helpers.js';
import { domDocument } from '../../src/codegen/browser/dom_documents.js';

// A reactive hole in an element a class instance makes is the instance's closure, at its
// address under the instance's (`:~Box:1:make:@0`, a lambda of `make`'s): the host reads
// it there, and the instance answers. The element's \`$new\` is sent from the scope that
// makes it, and the element's value is the address its reply names.

const HOST = {
  public: {
    // An element is an instance of the host's `node`: what a reply of one says it is.
    node: [{ args: ['Anything'], re: [':node'], writes: false }],
  },
};
const remotes = [{ path: 'Scene', service: HOST }];

describe('a reactive hole in an element a class instance\'s function makes', () => {
  const script = `
    use :node = "Scene"
    Box = *(initial Text) -> {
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
    @forwarded = {
      b = Box("ready")
      return b.make()
    }
  `;

  it('names the instance, which answers the host', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: 'a', op: 'build.', from: 'c' } },
        { output: { id: '1', op: [[{ children: ['#<:~Box:1:make:@0>'] }], '$new'], ty: [[{ children: [['%f', { re: ['Text'], writes: false }]] }]], to: 'Scene:node', from: ':~Box:1:make' } },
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
        { output: { id: '1', op: [[{ children: ['#<:~Box:1:make:@0>'] }], '$new'], ty: [[{ children: [['%f', { re: ['Text'], writes: false }]] }]], to: 'Scene:node', from: ':~Box:1:make' } },
        { input: { id: '1', re: ['#<Scene:node:1>'], ty: ['Scene:node'], to: ':~Box:1:make', from: 'Scene:node' } },
        { output: { id: '2', op: [[{ children: ['#<:~Box:1:shout:@0>'] }], '$new'], ty: [[{ children: [['%f', { re: ['Text'], writes: false }]] }]], to: 'Scene:node', from: ':~Box:1:shout' } },
        { input: { id: 's', op: '@0', to: ':~Box:1:shout:@0', from: 'Scene' } },
        { output: { id: 's', re: ['ready!'], ty: ['Text'], to: 'Scene', from: ':~Box:1:shout:@0' } },
        { input: { id: 't', op: '@0', to: ':~Box:1:make:@0', from: 'Scene' } },
        { output: { id: 't', re: ['ready'], ty: ['Text'], to: 'Scene', from: ':~Box:1:make:@0' } },
      ],
    });
  });

  // The host may read a hole of the element it's making before it replies to the $new: the
  // instance answers while its function waits.
  it('a hole is read while the element\'s $new waits', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: 'a', op: 'made', from: 'c' } },
        { output: { id: '1', op: [[{ children: ['#<:~Box:1:make:@0>'] }], '$new'], ty: [[{ children: [['%f', { re: ['Text'], writes: false }]] }]], to: 'Scene:node', from: ':~Box:1:make' } },
        { input: { id: 's', op: '@0', to: ':~Box:1:make:@0', from: 'Scene' } },
        { output: { id: 's', re: ['ready'], ty: ['Text'], to: 'Scene', from: ':~Box:1:make:@0' } },
        { input: { id: '1', re: ['#<Scene:node:1>'], ty: ['Scene:node'], to: ':~Box:1:make', from: 'Scene:node' } },
        { output: { id: 'a', re: ['#<Scene:node:1>'], ty: ['Scene:node'], to: 'c' } },
      ],
    });
  });

  // The function that makes an element replies with the type the host's document gives it.
  it('a reply of the element carries its type', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: 'a', op: 'forwarded', from: 'c' } },
        { output: { id: '1', op: [[{ children: ['#<:~Box:1:make:@0>'] }], '$new'], ty: [[{ children: [['%f', { re: ['Text'], writes: false }]] }]], to: 'Scene:node', from: ':~Box:1:make' } },
        { input: { id: '1', re: ['#<Scene:node:1>'], ty: ['Scene:node'], to: ':~Box:1:make', from: 'Scene:node' } },
        { output: { id: 'a', re: ['#<Scene:node:1>'], ty: ['Scene:node'], to: 'c' } },
      ],
    });
  });

  // Bound untyped first (`el = b.make()`), it takes the call's type, and replies with it.
  it('the element\'s value is the address its $new\'s reply names', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: 'a', op: 'made', from: 'c' } },
        { output: { id: '1', op: [[{ children: ['#<:~Box:1:make:@0>'] }], '$new'], ty: [[{ children: [['%f', { re: ['Text'], writes: false }]] }]], to: 'Scene:node', from: ':~Box:1:make' } },
        { input: { id: '1', re: ['#<Scene:node:1>'], ty: ['Scene:node'], to: ':~Box:1:make', from: 'Scene:node' } },
        { output: { id: 'a', re: ['#<Scene:node:1>'], ty: ['Scene:node'], to: 'c' } },
      ],
    });
  });
});

describe('a reactive hole in a class instance\'s element projection', () => {
  const script = `
    use :node = "Scene"
    Box = *(initial Text) -> {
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
        { output: { id: '1', op: [[{ children: ['[', '#<:~Box:1:@0>', ']'] }], '$new'], ty: [[{ children: ['Text', ['%f', { re: ['Text'], writes: false }], 'Text'] }]], to: 'Scene:node', from: ':~Box:1' } },
        { input: { id: '1', re: ['#<Scene:node:1>'], ty: ['Scene:node'], to: ':~Box:1', from: 'Scene:node' } },
        { input: { id: 's', op: '@0', to: ':~Box:1:@0', from: 'Scene' } },
        { output: { id: 's', re: ['ready'], ty: ['Text'], to: 'Scene', from: ':~Box:1:@0' } },
      ],
    });
  });
});

// HTML makes its elements by its classes' `$new` (`div`), not a function: an element is an
// instance of the class, typed by its address, as its `$new` declares.
describe('an element a host\'s class makes', () => {
  const script = `
    use :div = HTML
    @make = () -> <div>hi</div>
    @forwarded = { return @make() }
  `;

  it('a reply of the element carries its class\'s type', async () => {
    await createActor(script, {
      compileOptions: { remotes: [{ path: 'HTML', service: domDocument }] },
      expects: [
        { input: { id: 'a', op: 'make', from: 'c' } },
        { output: { id: '1', op: [[{ children: ['hi'] }], '$new'], ty: [[{ children: ['Text'] }]], to: 'HTML:div', from: ':make' } },
        { input: { id: '1', re: ['#<HTML:div:1>'], ty: ['HTML:div'], from: 'HTML' } },
        { output: { id: 'a', re: ['#<HTML:div:1>'], ty: ['HTML:div'], to: 'c' } },
        { input: { id: 'b', op: 'forwarded', from: 'c' } },
        { output: { id: '2', op: [[{ children: ['hi'] }], '$new'], ty: [[{ children: ['Text'] }]], to: 'HTML:div', from: ':make' } },
        { input: { id: '2', re: ['#<HTML:div:2>'], ty: ['HTML:div'], from: 'HTML' } },
        { output: { id: 'b', re: ['#<HTML:div:2>'], ty: ['HTML:div'], to: 'c' } },
      ],
    });
  });
});
