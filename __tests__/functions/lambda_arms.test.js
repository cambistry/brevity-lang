import { expectBehavior } from '../helpers.js';

// Each lambda answers at its own arm: a function reading only its own cell is no closure, so a
// lambda elsewhere isn't taken for its; and a capturing lambda called inside an index runs.
describe("a lambda's own arm", () => {
  const script = `
    term Column(slug: Text, name: Text)
    known = () -> List.map(["ax"]) (spec Text) -> { Column(slug: spec, name: "N") }
    placed = () -> {
      seen *List[Text] = []
      return List.map(known()) (c Column) -> {
        seen <- List.concat(seen, ["y"])
        c
      }
    }
    ns List[Text] = List.map(known()) (c Column) -> { c.name }
    @ns = () -> ns
    @placed = () -> List.map(placed()) (c Column) -> { c.slug }
    @idx = { n = 4; return List.map([1], (y Integer) -> y + n)[0] }
  `;

  it('is called, beside a function reading its own cell and inside an index', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'ns', fr: 'c' } },
      { output: { id: '1', re: 'N', ty: ['%t', 'List', 'Text'], to: 'c' } },
      { input: { id: '2', op: 'placed', fr: 'c' } },
      { output: { id: '2', re: 'ax', ty: ['%t', 'List', 'Text'], to: 'c' } },
      { input: { id: '3', op: 'idx', fr: 'c' } },
      { output: { id: '3', re: 5, ty: 'Integer', to: 'c' } },
    );
  });
});
