import { expectBehavior } from '../helpers.js';

// A reply inferred through what gives it: a handler replying a call to one of its file's
// functions, the function's reply (a dependency's profile is this handler's type, so a caller's
// untyped bind of it is a Text: kanban/bv/__main__.bv `to = Tickets.slug_of(newSlug)`); and a map
// whose function's block ends in a local it bound, declared or inferred, the local's type.
describe('a reply inferred through a call or a local', () => {
  const script = `
    slugify = (t Text) -> Text.lower(t)
    @slug_of = (title Text) -> slugify(title)
    @sums = (hs List[Integer]) -> List.map(hs) (h Integer) -> {
      y Integer = List.sum(List.take(hs, h))
      y
    }
    @counts = (hs List[Integer]) -> List.map(hs) (h Integer) -> {
      n = List.size(List.take(hs, h))
      n
    }
  `;

  it("is the function's reply, and the local's type", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { slug_of: 'A B' }, ty: 'Text', fr: 'c' } },
      { output: { id: '1', re: 'a b', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: { sums: [1, 2, 3] }, ty: ['%t', 'List', ['Integer', 'Integer', 'Integer']], fr: 'c' } },
      { output: { id: '2', re: [1, 3, 6], ty: ['%t', 'List', ['Integer', 'Integer', 'Integer']], to: 'c' } },
      { input: { id: '3', op: { counts: [5, 5] }, ty: ['%t', 'List', ['Integer', 'Integer']], fr: 'c' } },
      { output: { id: '3', re: [2, 2], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
    );
  });
});
