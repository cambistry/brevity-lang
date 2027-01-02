import { expectBehavior } from '../helpers.js';

// A `*List` cell appended to in place (src/in_place_writes.js): `xs.append!(v)` writes the List
// the cell holds where no other value holds it, so a loop of appends is linear. A List read out of
// the cell into another value (bound, passed, kept in another cell, the tail of another List)
// keeps its values when the cell is written after.
describe('a *List cell appended to in place', () => {
  const script = String.raw`
    xs *List[Integer] = []
    saved *List[Integer] = []
    @fill! = (n Integer) : Integer -> {
      over(List.range(n)) (i Integer) -> { if (not List.contains(xs, i * 10)) { xs.append!(i * 10) } }
      return List.size(xs)
    }
    @all = () -> xs
    @bound! = () : Integer -> {
      k = xs
      xs.append!(1)
      return List.size(k) * 1000 + List.size(xs)
    }
    stash! = (l List[Integer]) -> { saved <- l }
    @passed! = () : Integer -> {
      stash!(xs)
      xs.append!(2)
      return List.size(saved) * 1000 + List.size(xs)
    }
    @kept! = () : Integer -> {
      saved <- xs
      xs.append!(3)
      return List.size(saved) * 1000 + List.size(xs)
    }
    @shared! = () : Integer -> {
      ws = List.prepend(xs, 7)
      xs.append!(4)
      return List.size(ws) * 1000 + List.size(xs) * 10 + (List.last(ws) ?? 0)
    }
    ts *List[Text] = []
    names *Map[Text, Integer] = {}
    name = (n Integer) : Text -> "k#{n}"
    @named! = (n Integer) : Integer -> {
      ts.append!("#{name(n)}")
      names.put!("#{name(n)}", n)
      return List.size(List.append(ts, "#{name(n)}")) * 100 + (if (List.contains(ts, "#{name(n)}")) 10 else 0) + (if (Map.has?(names, "#{name(n)}")) 1 else 0)
    }
    @many = (n Integer) : Integer -> {
      own *List[Integer] = []
      over(List.range(n)) (i Integer) -> { own.append!(i * 2) }
      kept = own
      own.append!(1)
      return List.size(kept) * 1000000 + List.size(own) * 10 + (List.last(kept) ?? 0) - (n - 1) * 2
    }
  `;

  it('a loop of appends, each reading the cell; the List as written', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'fill!': 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'all', fr: 'c' } },
      { output: { id: '2', re: [0, 10, 20], ty: ['%t', 'List', ['Integer', 'Integer', 'Integer']], to: 'c' } },
    );
  });

  it('a List bound, passed, kept in another cell or the tail of another keeps its values when the cell is written', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'fill!': 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'bound!', fr: 'c' } },
      { output: { id: '2', re: 3004, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'passed!', fr: 'c' } },
      { output: { id: '3', re: 4005, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'kept!', fr: 'c' } },
      { output: { id: '4', re: 5006, ty: 'Integer', to: 'c' } },
      { input: { id: '5', op: 'shared!', fr: 'c' } },
      { output: { id: '5', re: 7073, ty: 'Integer', to: 'c' } },
      { input: { id: '6', op: 'all', fr: 'c' } },
      { output: { id: '6', re: [0, 10, 20, 1, 2, 3, 4], ty: ['%t', 'List', ['Integer', 'Integer', 'Integer', 'Integer', 'Integer', 'Integer', 'Integer']], to: 'c' } },
    );
  });

  it("a read keeping nothing of the cell, its other args a call of the actor's own", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'named!': 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 211, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { 'named!': 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 311, ty: 'Integer', to: 'c' } },
    );
  });

  it("a function's own cell, appended to in a loop of thousands, then bound and appended to", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { many: 20000 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 20000200010, ty: 'Integer', to: 'c' } },
    );
  });
});
