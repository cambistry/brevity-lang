import { expectBehavior } from '../helpers.js';

// A `*Map` cell written in place (src/in_place_writes.js): `m.put!(k, v)` and `m.remove!(k)` write
// the Map the cell holds where no other value holds it, so a loop of writes is linear. A Map read
// out of the cell into another value (bound, passed, kept in another cell) keeps its entries when
// the cell is written after.
describe('a *Map cell written in place', () => {
  const script = String.raw`
    c *Map[Text, Integer] = {}
    saved *Map[Text, Integer] = {}
    @fill! = (items List[Text]) : Integer -> {
      over(items) (i Text) -> { if (not Map.has?(c, i)) { c.put!(i, Map.size(c)) } }
      return Map.size(c)
    }
    @all = () -> c
    @bound! = () : Integer -> {
      k = c
      c.put!("zz", 99)
      c.remove!("a")
      return Map.size(k) * 1000 + Map.size(c)
    }
    stash! = (m Map[Text, Integer]) -> { saved <- m }
    @passed! = () : Integer -> {
      stash!(c)
      c.put!("q", 1)
      return Map.size(saved) * 1000 + Map.size(c)
    }
    @kept! = () : Integer -> {
      saved <- c
      c.remove!("q")
      return Map.size(saved) * 1000 + Map.size(c)
    }
    @many = (n Integer) : Integer -> {
      own *Map[Integer, Integer] = {}
      over(List.range(n)) (i Integer) -> { own.put!(i, i * 2) }
      kept = own
      own.remove!(0)
      return Map.size(kept) * 1000000 + Map.size(own) * 10 + (own[n - 1] ?? 0) - (n - 1) * 2
    }
  `;

  it('a loop of writes, each reading the cell; the Map as written', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'fill!': ['b', 'a', 'b', 'c'] }, ty: ['%t', 'List', ['Text', 'Text', 'Text', 'Text']], fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'all', fr: 'c' } },
      { output: { id: '2', re: [['a', 1], ['b', 0], ['c', 2]], ty: ['%t', 'Map', [['Text', 'Integer'], ['Text', 'Integer'], ['Text', 'Integer']]], to: 'c' } },
    );
  });

  it('a Map bound, passed or kept in another cell keeps its entries when the cell is written', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'fill!': ['b', 'a', 'c'] }, ty: ['%t', 'List', ['Text', 'Text', 'Text']], fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'bound!', fr: 'c' } },
      { output: { id: '2', re: 3003, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'passed!', fr: 'c' } },
      { output: { id: '3', re: 3004, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'kept!', fr: 'c' } },
      { output: { id: '4', re: 4003, ty: 'Integer', to: 'c' } },
    );
  });

  it("a function's own cell, written in a loop of thousands, then bound and written", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { many: 20000 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 20000199990, ty: 'Integer', to: 'c' } },
    );
  });
});
