import { expectBehavior } from '../helpers.js';

// A term built in a lambda of a local's field reads that local, whatever its name: here one
// named `m`, as the bv board's (kanban/bv/model/tickets.bv, `Dated(slug: s, created: m.created ?? "")`).
describe('a term built of a local named m', () => {
  const script = `
    term Meta(created: Text | null)
    term Dated(slug: Text, created: Text)
    @dated = (cs List[Text]) -> {
      ds List[Dated] = List.map(cs) (c Text) -> {
        m Meta = Meta(created: c)
        Dated(slug: "a", created: m.created ?? "")
      }
      List.map(ds) (d Dated) -> { "#{d.slug} #{d.created}" }
    }
  `;

  it('its field reads the local', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[['2026-12-05', '2026-12-06']], 'dated'], ty: ['%t', 'List', ['Text', 'Text']], from: 'c' } },
      { output: { id: '1', re: ['a 2026-12-05', 'a 2026-12-06'], ty: ['%t', 'List', ['Text', 'Text']], to: 'c' } },
    );
  });
});
