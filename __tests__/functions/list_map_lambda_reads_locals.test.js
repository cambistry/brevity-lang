import { expectBehavior } from '../helpers.js';

// A List function's lambda reads its function's local lists, and a name it looked up in one
// is still there for what follows: each listed name held already as it is, any other made.

describe('a List.map lambda reading its function\'s locals', () => {
  const script = `
    term T(slug: Text, title: Text)
    all *List[T] = [T(slug: "a", title: "A"), T(slug: "b", title: "B")]
    slugOf = (n Text) -> Text.take(n, 1)
    fresh = (s Text) -> T(slug: s, title: "new #{s}")
    @relist! = (ns List[Text]) -> {
      held List[T] = all
      heldSlugs List[Text] = List.map(held) (t T) -> { t.slug }
      all <- List.map(ns) (n) -> {
        slug = slugOf(n)
        i = List.index_of(heldSlugs, slug)
        t T = if i >= 0 { List.at(held, i) as T } else { fresh(slug) }
        t
      }
      titles List[Text] = List.map(all) (t T) -> { t.title }
      return titles
    }
  `;

  it('takes each held element, and makes the others', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[['b.md', 'c.md', 'a.md']], 'relist!'], ty: ['%t', 'List', ['Text', 'Text', 'Text']], from: 'c' } },
      { output: { id: '1', re: ['B', 'new c', 'A'], ty: ['%t', 'List', ['Text', 'Text', 'Text']], to: 'c' } },
      { input: { id: '2', op: [[['c.md', 'd.md']], 'relist!'], ty: ['%t', 'List', ['Text', 'Text']], from: 'c' } },
      { output: { id: '2', re: ['new c', 'new d'], ty: ['%t', 'List', ['Text', 'Text']], to: 'c' } },
    );
  });
});
