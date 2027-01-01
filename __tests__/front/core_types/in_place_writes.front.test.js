import { compileTree, functionIn, printContract } from '../helpers.js';

// A `*Map` cell written in place (src/in_place_writes.js): `m.put!(k, v)` and `m.remove!(k)` are
// the cell's write of its own value, made in the Map it holds where no other value holds it. Its
// declaration says so, as does each read that keeps nothing of the Map.

describe('a *Map cell written in place', () => {
  const tree = compileTree(String.raw`
    held *Map[Text, Integer] = {}
    plain *Map[Text, Integer] = {}
    fill! = (items List[Text]) : Integer -> {
      over(items) (i Text) -> { if (not Map.has?(held, i)) { held.put!(i, Map.size(held)) } }
      held.remove!("x")
      n = held["a"]
      kept = held
      gone = Map.remove(held, "a")
      plain <- Map.put(held, "b", 2)
      had = Map.has?(plain, "b")
      return n ?? 0
    }
    @local = () : Integer -> {
      own *Map[Text, Integer] = {}
      own.put!("a", 1)
      return Map.size(own)
    }
  `);
  const actor = tree.actors.find(a => a.name == null);
  const nodes = (root, type) => {
    const out = [];
    const seen = new WeakSet();
    const visit = (n) => {
      if (!n || typeof n !== 'object' || seen.has(n)) return;
      seen.add(n);
      if (n.type === type) out.push(n);
      for (const [k, v] of Object.entries(n)) if (k !== 'ty' && k !== 'binding' && k !== 'declares') visit(v);
    };
    visit(root);
    return out;
  };
  const fill = functionIn(tree, 'fill!');

  it('a write of the cell by put or remove of its own value, in place; another cell\'s put, not', () => {
    expect(nodes(fill, 'SetStatement').map(s => `${printContract(s)} <- ${printContract(s.value)}`)).toEqual([
      'held <- Map.put in place', 'held <- Map.remove in place', 'plain <- Map.put',
    ]);
  });

  it('its declaration, and a local cell\'s; a cell never written in place is not', () => {
    expect(actor.stateVarDecls.map(printContract)).toEqual([
      'held tagged ["%t","Map",["Text","Integer"]], written in place',
      'plain tagged ["%t","Map",["Text","Integer"]]',
    ]);
    expect(nodes(functionIn(tree, '@local'), 'RefDecl').map(printContract)).toEqual(['own written in place']);
  });

  it('a read keeping nothing of the Map passes; a read keeping it, or remove\'s, does not', () => {
    expect(nodes(fill, 'RefRead').map(printContract)).toEqual([
      'held passing', 'held passing', 'held passing', 'held passing', 'held passing', 'held', 'held', 'held passing', 'plain',
    ]);
  });
});
