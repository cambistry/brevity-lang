import { expectBehavior } from '../helpers.js';

// A List function's put of what the List's element doesn't hold composes the element in transit,
// and a slot whose type is written takes it (notes/map-and-collection-literals-2026-12-26.md).
// Each value goes out tagged as itself.
describe('a composed List, its type written', () => {
  const script = `
    f = (x Integer) -> x * 2
    mixed = () : List[Integer | Text] -> [1, "a"]
    @appended = () -->
      xs List[Integer | Text] = [1, 2] |> List.append("a") |> List.prepend("b")
      return xs
    end @appended
    @joined = () -->
      xs List[Integer | Text] = List.concat([1], ["a"])
      return xs
    end @joined
    @replaced = () : List[Integer | Text] -> List.replace([1, 2, 1], 1, "x")
    @declared = () : List[Integer] -> [1, 2]
    @written = () -->
      r = mixed()
      return r
    end @written
    @fns = (n Integer) -->
      xs List[(Integer) -> (Integer) | Integer] = [&f, n]
      return List.size(xs)
    end @fns
  `;

  it('each put, and the List replied', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'appended', fr: 'c' } },
      { output: { id: '1', re: ['b', 1, 2, 'a'], ty: ['%t', 'List', ['Text', 'Integer', 'Integer', 'Text']], to: 'c' } },
      { input: { id: '2', op: 'joined', fr: 'c' } },
      { output: { id: '2', re: [1, 'a'], ty: ['%t', 'List', ['Integer', 'Text']], to: 'c' } },
      { input: { id: '3', op: 'replaced', fr: 'c' } },
      { output: { id: '3', re: ['x', 2, 'x'], ty: ['%t', 'List', ['Text', 'Integer', 'Text']], to: 'c' } },
    );
  });

  it("a declared reply's List, one held through a call, and functions in one", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'declared', fr: 'c' } },
      { output: { id: '1', re: [1, 2], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
      { input: { id: '2', op: 'written', fr: 'c' } },
      { output: { id: '2', re: [1, 'a'], ty: ['%t', 'List', ['Integer', 'Text']], to: 'c' } },
      { input: { id: '3', op: { fns: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: 2, ty: 'Integer', to: 'c' } },
    );
  });
});
