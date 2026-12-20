import { expectBehavior } from '../helpers.js';

// A List function's lambda whose last line is a local bound to a call with a named arg replies
// that local, as any lambda's last line does: each element the call's value, not a List of it.

describe('a map\'s lambda ending in a local bound to a named-arg call', () => {
  const script = `
    term Meta(created: Text | null)
    shown = (created: Text) -> created
    @named = (cs List[Text]) -> {
      List.map(cs) (c Text) -> {
        m Meta = Meta(created: c)
        r Text = shown(created: m.created ?? "")
        r
      }
    }
  `;

  it('replies each element its value: one, and two', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { named: '2026-12-07' }, ty: ['%t', 'List', 'Text'], fr: 'c' } },
      { output: { id: '1', re: '2026-12-07', ty: ['%t', 'List', 'Text'], to: 'c' } },
      { input: { id: '2', op: { named: ['a', 'b'] }, ty: ['%t', 'List', ['Text', 'Text']], fr: 'c' } },
      { output: { id: '2', re: ['a', 'b'], ty: ['%t', 'List', ['Text', 'Text']], to: 'c' } },
    );
  });
});
