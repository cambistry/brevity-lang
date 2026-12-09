import { createActor } from '../helpers.js';
import { document as DIR } from '../../opre/dir.mjs';

// A class reads the entries of a Dir its actor holds, `ds[k]`, as the actor does
// (notes/dir-names-entries-and-path-2026-12-01.md): from its own functions and from a
// lambda inside one, with a key the class computes. The host is played by the test.

const script = `
  use Dir
  term Doc(Text) {
    @title = (d Doc) -> {
      t Text = ...d
      Text.before(t, "\\n")
    }
  }
  docs = Dir[Doc]("./tickets/*.md")
  C = *() -> {
    @titles = (ks List[Text]) -> {
      r List[Text] = List.map(ks) (s) -> { docs["#{s}.md"].title }
      return r
    }
    @title = (k Text) -> {
      x Text = docs[k].title
      return x
    }
  }
  c = C()
  @titles = (ks List[Text]) -> {
    r List[Text] = c.titles(ks)
    return r
  }
  @title = (k Text) -> {
    x Text = c.title(k)
    return x
  }
`;
const remotes = [{ path: 'Dir', service: DIR }];

describe('a class reads its actor\'s Dir', () => {
  it('in a lambda, at a key it computes', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./tickets/*.md'], '$new'], ty: [['Text']], to: 'Dir' } },
        { input: { id: '1', re: ['#<Dir:1>', { path: '/tickets' }], ty: ['Dir', { path: 'Text' }], from: 'Dir' } },
        { input: { id: 'a', op: [[['a', 'b']], 'titles'], ty: [[['%t', 'List', ['Text']]]], from: 'c' } },
        { output: { id: '1', op: 'read', to: 'Dir:1:[a.md]', from: ':~C:1:titles:@0' } },
        { input: { id: '1', re: ['A\nbody', 'v1'], ty: ['Text', 'Text'], to: ':~C:1:titles:@0' } },
        { output: { id: '2', op: 'read', to: 'Dir:1:[b.md]', from: ':~C:1:titles:@0' } },
        { input: { id: '2', re: ['B\nbody', 'v1'], ty: ['Text', 'Text'], to: ':~C:1:titles:@0' } },
        { output: { id: 'a', re: [['A', 'B']], ty: [['%t', 'List', ['Text']]], to: 'c' } },
      ],
    });
  });

  it('in its own function', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./tickets/*.md'], '$new'], ty: [['Text']], to: 'Dir' } },
        { input: { id: '1', re: ['#<Dir:1>', { path: '/tickets' }], ty: ['Dir', { path: 'Text' }], from: 'Dir' } },
        { input: { id: 'a', op: [['a.md'], 'title'], ty: [['Text']], from: 'c' } },
        { output: { id: '1', op: 'read', to: 'Dir:1:[a.md]', from: ':~C:1:title' } },
        { input: { id: '1', re: ['A\nbody', 'v1'], ty: ['Text', 'Text'], to: ':~C:1:title' } },
        { output: { id: 'a', re: ['A'], ty: ['Text'], to: 'c' } },
      ],
    });
  });
});
