import { compileTree } from '../helpers.js';

// A hole reads only its actor's state (notes/live-text-parts-2026-12-06.md): a name of where it's
// written, a param of the function or of a lambda around it, or a local, is refused where the hole
// is, and a '#{ }' outside it reads the name once, as the element is made. A live node slot is a
// hole too.

const remotes = [{ path: 'Scene', service: { public: { node: [{ args: ['Anything'], re: [':node'], writes: false }] } } }];

describe('an element\'s hole refuses a name local to where it\'s written', () => {
  it('a param of the function', () => {
    expect(() => compileTree(`
      use :node = "Scene"
      row = (i Integer) -> <node>{{ i }}</node>
      @go = { return row(1) }
    `, { remotes })).toThrow("A '{{ }}' hole reads 'i', a name local to where it's written: a hole reads only its actor's state, and '#{ i }' reads it once");
  });

  it('a param a snapshot in it reads', () => {
    expect(() => compileTree(`
      use :node = "Scene"
      n *Integer = 2
      row = (i Integer) -> <node>{{ "#{i} of #{n}" }}</node>
      @go = { return row(1) }
    `, { remotes })).toThrow("A '{{ }}' hole reads 'i', a name local to where it's written");
  });

  it('a param of an over\'s lambda around it', () => {
    expect(() => compileTree(`
      use :node = "Scene"
      xs *List[Integer] = [1, 2]
      el = <node>{ over(xs) (x Integer) -> <node>{{ x }}</node> }</node>
    `, { remotes })).toThrow("A '{{ }}' hole reads 'x', a name local to where it's written");
  });

  it('in a live slot, a param a lambda in it reads', () => {
    expect(() => compileTree(`
      use :node = "Scene"
      xs *List[Integer] = [1, 2]
      row = (i Integer) -> <node>{ over(xs) (x Integer) -> <node>#{i}</node> }</node>
      @go = { return row(1) }
    `, { remotes })).toThrow("A node slot that reads a cell is followed live, and it reads 'i', a name local to where it's written: a live slot reads only its actor's state");
  });
});

describe('an element\'s hole reads', () => {
  it('a cell, beside a snapshot of the param', () => {
    expect(() => compileTree(`
      use :node = "Scene"
      n *Integer = 2
      row = (i Integer) -> <node>#{i} of {{ n }}</node>
      @go = { return row(1) }
    `, { remotes })).not.toThrow();
  });

  it('a lambda\'s own param, in a lambda in it', () => {
    expect(() => compileTree(`
      use :node = "Scene"
      xs *List[Integer] = [1, 2]
      row = (x Integer) -> <node>{ over(xs) (x Integer) -> <node>#{x}</node> }</node>
      @go = { return row(1) }
    `, { remotes })).not.toThrow();
  });
});
