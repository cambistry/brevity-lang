import { compileTree, functionIn, printContract } from '../helpers.js';

// A `*Map` or `*List` cell written in place (src/in_place_writes.js): `m.put!(k, v)`,
// `m.remove!(k)` and `xs.append!(v)` are the cell's write of its own value, made in the value it
// holds where no other value holds it. Its declaration says so, and its kind, as does each read
// that keeps nothing of its value.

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
      'held tagged ["%t","Map",["Text","Integer"]], written in place as a Map',
      'plain tagged ["%t","Map",["Text","Integer"]]',
    ]);
    expect(nodes(functionIn(tree, '@local'), 'RefDecl').map(printContract)).toEqual(['own written in place as a Map']);
  });

  it('a read keeping nothing of the Map passes; a read keeping it, or remove\'s, does not', () => {
    expect(nodes(fill, 'RefRead').map(printContract)).toEqual([
      'held passing', 'held passing', 'held passing', 'held passing', 'held passing', 'held', 'held', 'held passing', 'plain',
    ]);
  });
});

describe('a *List cell written in place', () => {
  const tree = compileTree(String.raw`
    xs *List[Integer] = []
    ys *List[Integer] = []
    fill! = (n Integer) : Integer -> {
      over(List.range(n)) (i Integer) -> { if (not List.contains(xs, i)) { xs.append!(List.size(xs)) } }
      first = List.first(xs) ?? 0
      kept = xs
      more = List.prepend(xs, 0)
      ys <- List.append(xs, 1)
      ys <- List.append(ys, 2)
      return first
    }
    @local = () : Integer -> {
      own *List[Text] = []
      own.append!("a")
      return List.size(own)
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

  it('an append of the cell to its own value, in place; another cell\'s, of another value, not', () => {
    expect(nodes(fill, 'SetStatement').map(s => `${printContract(s)} <- ${printContract(s.value)}`)).toEqual([
      'xs <- List.append in place', 'ys <- List.append', 'ys <- List.append in place',
    ]);
  });

  it('its declaration, and a local cell\'s, as a List', () => {
    expect(actor.stateVarDecls.map(printContract)).toEqual([
      'xs tagged ["%t","List",["Integer"]], written in place as a List',
      'ys tagged ["%t","List",["Integer"]], written in place as a List',
    ]);
    expect(nodes(functionIn(tree, '@local'), 'RefDecl').map(printContract)).toEqual(['own written in place as a List']);
  });

  it('a read keeping nothing of the List passes; one keeping it, or prepend\'s, does not', () => {
    expect(nodes(fill, 'RefRead').map(printContract)).toEqual([
      'xs passing', 'xs passing', 'xs passing', 'xs passing', 'xs', 'xs', 'xs passing', 'ys passing',
    ]);
  });
});
