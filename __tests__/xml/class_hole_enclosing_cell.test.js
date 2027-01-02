import { createActor } from '../helpers.js';

// A class's hole that reads a cell of an actor enclosing it (the file's, or an enclosing class's)
// replays on that cell's writes, as a hole reading the class's own cell does: the class holds the
// cell's value, kept by a `sub` to it (src/extract_passes.js subscribeEnclosingHoleReads). Its
// first reply is the value now. A class's own cell of the name is the one its hole reads.

const remotes = [{ path: 'Scene', service: { public: { node: [{ args: ['Anything'], re: [':node'], writes: false }] } } }];

describe('a class\'s hole reading an enclosing actor\'s cell', () => {
  const script = `
    use :node = "Scene"
    query *Text = ""
    @pub *Text = "p"
    Row = (name: Text) -> *{
      label = "row {{ query }} {{ @pub }}"
      @view = () -> <node>{{ name }}/{{ query }}</node>
      @labelled = () -> <node>{{ label }}</node>
    }
    Outer = () -> *{
      mid *Text = "m"
      Inner = () -> *{
        @view = () -> <node>{{ mid }}/{{ query }}</node>
      }
      i = Inner()
      @view = () -> i.view()
      @setMid! = (v Text) -> { mid <- v }
    }
    Shadow = () -> *{
      query *Text = "own"
      @view = () -> <node>{{ query }}</node>
    }
    r = Row(name: "one")
    o = Outer()
    s = Shadow()
    @row. = { el = r.view() }
    @labelled. = { el = r.labelled() }
    @inner. = { el = o.view() }
    @shadow. = { el = s.view() }
    @find. = (q Text) -> { query <- q }
    @pubSet. = (v Text) -> { @pub <- v }
    @mid! = (v Text) -> { o.setMid!(v) }
  `;

  it('replays on the file\'s write', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: '1', op: 'row.', fr: 'c' } },
        { output: { id: '3', op: { $new: { children: ['#<:~Row:1:view:@0>', '/', '#<:~Row:1:view:@1>'] } }, ty: { children: [['%f', { re: ['Text'], writes: false }], 'Text', ['%f', { re: ['Text'], writes: false }]] }, to: 'Scene:node', fr: ':~Row:1:view' } },
        { input: { id: '3', re: '#<Scene:node:1>', ty: 'Scene:node', to: ':~Row:1:view', fr: 'Scene:node' } },
        { input: { id: 's', op: '$sub', to: ':~Row:1:view:@1', fr: 'Scene' } },
        { output: { id: 's', re: '', ty: 'Text', to: 'Scene', fr: ':~Row:1:view:@1' } },
        { input: { id: '2', op: { 'find.': 'tw' }, ty: 'Text', fr: 'c' } },
        { output: { id: 's', re: 'tw', ty: 'Text', to: 'Scene', fr: ':~Row:1:view:@1' } },
      ],
    });
  });

  it('in a live string the class binds, on each cell it reads', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: '1', op: 'labelled.', fr: 'c' } },
        { output: { id: '3', op: { $new: { children: ['#<:~Row:1:labelled:@0>'] } }, ty: { children: [['%f', { re: ['Text'], writes: false }]] }, to: 'Scene:node', fr: ':~Row:1:labelled' } },
        { input: { id: '3', re: '#<Scene:node:1>', ty: 'Scene:node', to: ':~Row:1:labelled', fr: 'Scene:node' } },
        { input: { id: 'l', op: '$sub', to: ':~Row:1:labelled:@0', fr: 'Scene' } },
        { output: { id: 'l', re: 'row  p', ty: 'Text', to: 'Scene', fr: ':~Row:1:labelled:@0' } },
        { input: { id: '2', op: { 'find.': 'tw' }, ty: 'Text', fr: 'c' } },
        { output: { id: 'l', re: 'row tw p', ty: 'Text', to: 'Scene', fr: ':~Row:1:labelled:@0' } },
        { input: { id: '3', op: { 'pubSet.': 'P' }, ty: 'Text', fr: 'c' } },
        { output: { id: 'l', re: 'row tw P', ty: 'Text', to: 'Scene', fr: ':~Row:1:labelled:@0' } },
      ],
    });
  });

  it('in a class inside a class, on the enclosing class\'s write and the file\'s', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: '1', op: 'inner.', fr: 'c' } },
        { output: { id: '3', op: { $new: { children: ['#<:~Outer:1:~Inner:1:view:@0>', '/', '#<:~Outer:1:~Inner:1:view:@1>'] } }, ty: { children: [['%f', { re: ['Text'], writes: false }], 'Text', ['%f', { re: ['Text'], writes: false }]] }, to: 'Scene:node', fr: ':~Outer:1:~Inner:1:view' } },
        { input: { id: '3', re: '#<Scene:node:1>', ty: 'Scene:node', to: ':~Outer:1:~Inner:1:view', fr: 'Scene:node' } },
        { input: { id: 'm', op: '$sub', to: ':~Outer:1:~Inner:1:view:@0', fr: 'Scene' } },
        { output: { id: 'm', re: 'm', ty: 'Text', to: 'Scene', fr: ':~Outer:1:~Inner:1:view:@0' } },
        { input: { id: '2', op: { 'mid!': 'M' }, ty: 'Text', fr: 'c' } },
        { output: { id: 'm', re: 'M', ty: 'Text', to: 'Scene', fr: ':~Outer:1:~Inner:1:view:@0' } },
        { output: { id: '2', re: '#<:>', ty: '*', to: 'c' } },
        { input: { id: 'q', op: '$sub', to: ':~Outer:1:~Inner:1:view:@1', fr: 'Scene' } },
        { output: { id: 'q', re: '', ty: 'Text', to: 'Scene', fr: ':~Outer:1:~Inner:1:view:@1' } },
        { input: { id: '3', op: { 'find.': 'tw' }, ty: 'Text', fr: 'c' } },
        { output: { id: 'q', re: 'tw', ty: 'Text', to: 'Scene', fr: ':~Outer:1:~Inner:1:view:@1' } },
      ],
    });
  });

  it('a class\'s own cell of the name is the one it reads', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: '1', op: 'shadow.', fr: 'c' } },
        { output: { id: '1', op: { $new: { children: ['#<:~Shadow:1:view:@0>'] } }, ty: { children: [['%f', { re: ['Text'], writes: false }]] }, to: 'Scene:node', fr: ':~Shadow:1:view' } },
        { input: { id: '1', re: '#<Scene:node:1>', ty: 'Scene:node', to: ':~Shadow:1:view', fr: 'Scene:node' } },
        { input: { id: 'h', op: '$sub', to: ':~Shadow:1:view:@0', fr: 'Scene' } },
        { output: { id: 'h', re: 'own', ty: 'Text', to: 'Scene', fr: ':~Shadow:1:view:@0' } },
        { input: { id: '2', op: { 'find.': 'x' }, ty: 'Text', fr: 'c' } },
        { input: { id: '3', op: { 'pubSet.': 'P' }, ty: 'Text', fr: 'c' } },
        { input: { id: 'h2', op: '$sub', to: ':~Shadow:1:view:@0', fr: 'Scene' } },
        { output: { id: 'h2', re: 'own', ty: 'Text', to: 'Scene', fr: ':~Shadow:1:view:@0' } },
      ],
    });
  });
});
