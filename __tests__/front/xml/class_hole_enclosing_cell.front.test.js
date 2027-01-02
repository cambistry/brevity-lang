import { compileTree, printContract } from '../helpers.js';

// A class's hole that reads an enclosing actor's cell reads a cell of the class's own, which a
// `sub` to the enclosing cell keeps (src/extract_passes.js subscribeEnclosingHoleReads): the hole
// replays on it, as on any cell of its actor's.

const remotes = [{ path: 'Scene', service: { public: { node: [{ args: ['Anything'], re: [':node'], writes: false }] } } }];

const tree = compileTree(`
  use :node = "Scene"
  query *Text = ""
  k Text = "K"
  Row = (name: Text) -> *{
    @view = () -> <node>{{ name }}/{{ query }}/{{ k }}</node>
  }
  Shadow = () -> *{
    query *Text = "own"
    @view = () -> <node>{{ query }}</node>
  }
  @find. = (q Text) -> { query <- q }
`, { remotes });
const holes = (cls) => tree.actors.find(a => a.name === cls).functions.filter(f => f.hole).map(printContract);
const subs = (cls) => (tree.actors.find(a => a.name === cls).initBody || []).filter(s => s.expr?.type === 'SubscribeCall').map(s => `${printContract(s.expr)}: ${printContract(s.expr.target)}`);

describe('a class\'s hole reading an enclosing actor\'s cell', () => {
  it('replays on the cell the class keeps of it; a constant is read as it is', () => {
    expect(holes('Row')).toEqual([
      '@view:@0 replies ["Text"], () -> (Text), as a value () -> (Text), at :view:@0',
      '@view:@1 replies ["Text"], () -> (Text), as a value () -> (Text), replays on outer0__, at :view:@1',
      '@view:@2 replies ["Text"], () -> (Text), as a value () -> (Text), at :view:@2',
    ]);
  });

  it('the class subscribes to the enclosing cell', () => {
    expect(subs('Row')).toEqual(['sub: query to static query in (file), 1 up']);
  });

  it('a class\'s own cell of the name is the one it reads', () => {
    expect(holes('Shadow')).toEqual(['@view:@0 replies ["Text"], () -> (Text), as a value () -> (Text), replays on query, at :view:@0']);
    expect(subs('Shadow')).toEqual([]);
  });
});
