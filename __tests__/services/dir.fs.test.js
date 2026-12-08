import { compileSource, createActor } from '../helpers.js';
import { document as DIR } from '../../opre/dir.mjs';

// `Dir` is a service of the host beside `File` (notes/dir-names-entries-and-path-2026-12-01.md):
// `Dir[C](glob)` asks the host for the collection of files the glob names. Its entry
// `ds[k]` is the File at `Dir:N:[k]`, read and written as C; `names` and `path` are the
// Dir's own. The host is played here by the test, with Dir's own document; opre's is
// tested in __tests__/opre/files. Each target only sends the messages.

const script = `
  use Dir
  type Doc(Text) {
    @body = (d Doc) -> {
      t Text = ...d
      t
    }
  }
  ds = Dir[Doc]("./tickets/*.md")
  last *Text = ""
  @names = {
    ns List[Text] = ds.names
    return ns
  }
  @path = {
    :path = ds
    return path
  }
  @body = (k Text) -> {
    d Doc | null = ds[k]
    b Text = Doc.body(d ?? Doc("none"))
    return b
  }
  fileOf = (slug Text) -> "#{slug}.md"
  @bySlug = (slug Text) -> {
    d Doc | null = ds[fileOf(slug)]
    b Text = Doc.body(d ?? Doc("none"))
    return b
  }
  @put! = (k Text, b Text) -> { ds[k] <- Doc(b) }
  @create! = (k Text, b Text) -> {
    r Text = ds[k].write!(Doc(b), if: null)
    return r
  }
  @raw = (k Text) -> {
    text, version = ds[k].read
    t Text = text ?? "none"
    v Text = version ?? "none"
    return t, v
  }
  @drop! = (k Text) -> {
    r Text = ds[k].delete!()
    return r
  }
  @bang! = (ks List[Text]) -> {
    over(ks) (n Text) -> {
      d Doc | null = ds[n]
      ds[n] <- Doc("#{Doc.body(d ?? Doc("none"))}!")
    }
  }
  unlist! = (k Text, card Text) -> {
    d Doc | null = ds[k]
    held List[Text] = Text.lines(Doc.body(d ?? Doc("")))
    left List[Text] = List.filter(held) (c) -> { c != card }
    if List.contains(held, card) { ds[k] <- Doc(List.join(left, "\\n")) }
  }
  @clear! = (k Text) -> {
    drop! = (n Text) -> { ds[n].delete! }
    drop!(k)
  }
  @watch. = (k Text) -> { sub ds[k], (d Doc | null) -> { last <- Doc.body(d ?? Doc("gone")) } }
  @watch_all. = { sub... ds, (k Text, d Doc | null) -> { last <- k } }
  @watch_names. = { sub ds.names, (ns List[Text]) -> { last <- List.join(ns, ",") } }
`;
const remotes = [{ path: 'Dir', service: DIR }];
describe('a Dir, through the host', () => {
  it('names its entries, and says its path', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./tickets/*.md'], '$new'], ty: [['Text']], to: 'Dir' } },
        { input: { id: '1', re: ['#<Dir:1>', { path: '/tickets' }], ty: ['Dir', { path: 'Text' }], from: 'Dir' } },
        { input: { id: 'a', op: 'names', from: 'c' } },
        { output: { id: '2', op: 'names', to: 'Dir:1', from: ':names' } },
        { input: { id: '2', re: [['a.md', 'b.md']], ty: [['%t', 'List', ['Text']]] } },
        { output: { id: 'a', re: [['a.md', 'b.md']], ty: [['%t', 'List', ['Text']]], to: 'c' } },
        { input: { id: 'b', op: 'path', from: 'c' } },
        { output: { id: '3', op: 'path', to: 'Dir:1', from: ':path' } },
        { input: { id: '3', re: ['/tickets'], ty: ['Text'] } },
        { output: { id: 'b', re: ['/tickets'], ty: ['Text'], to: 'c' } },
      ],
    });
  });

  it('reads an entry as its type, and a missing one as null', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./tickets/*.md'], '$new'], ty: [['Text']], to: 'Dir' } },
        { input: { id: '1', re: ['#<Dir:1>', { path: '/tickets' }], ty: ['Dir', { path: 'Text' }], from: 'Dir' } },
        { input: { id: 'a', op: [['a.md'], 'body'], ty: [['Text']], from: 'c' } },
        { output: { id: '2', op: 'read', to: 'Dir:1:[a.md]', from: ':body' } },
        { input: { id: '2', re: ['# A', 'v1'], ty: ['Text', 'Text'] } },
        { output: { id: 'a', re: ['# A'], ty: ['Text'], to: 'c' } },
        { input: { id: 'b', op: [['zz.md'], 'body'], ty: [['Text']], from: 'c' } },
        { output: { id: '3', op: 'read', to: 'Dir:1:[zz.md]', from: ':body' } },
        { input: { id: '3', re: [null, null], ty: ['null', 'null'] } },
        { output: { id: 'b', re: ['none'], ty: ['Text'], to: 'c' } },
      ],
    });
  });

  it('an entry\'s key holding a colon is quoted with its brackets', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./tickets/*.md'], '$new'], ty: [['Text']], to: 'Dir' } },
        { input: { id: '1', re: ['#<Dir:1>', { path: '/tickets' }], ty: ['Dir', { path: 'Text' }], from: 'Dir' } },
        { input: { id: 'a', op: [['a:b.md'], 'body'], ty: [['Text']], from: 'c' } },
        { output: { id: '2', op: 'read', to: "Dir:1:'[a:b.md]'", from: ':body' } },
        { input: { id: '2', re: [null, null], ty: ['null', 'null'] } },
        { output: { id: 'a', re: ['none'], ty: ['Text'], to: 'c' } },
      ],
    });
  });

  it('a key a call computes is its value', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./tickets/*.md'], '$new'], ty: [['Text']], to: 'Dir' } },
        { input: { id: '1', re: ['#<Dir:1>', { path: '/tickets' }], ty: ['Dir', { path: 'Text' }], from: 'Dir' } },
        { input: { id: 'a', op: [['a'], 'bySlug'], ty: [['Text']], from: 'c' } },
        { output: { id: '2', op: 'read', to: 'Dir:1:[a.md]', from: ':bySlug' } },
        { input: { id: '2', re: ['# A', 'v1'], ty: ['Text', 'Text'] } },
        { output: { id: 'a', re: ['# A'], ty: ['Text'], to: 'c' } },
      ],
    });
  });

  it('<- writes an entry whole, creating or replacing it', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./tickets/*.md'], '$new'], ty: [['Text']], to: 'Dir' } },
        { input: { id: '1', re: ['#<Dir:1>', { path: '/tickets' }], ty: ['Dir', { path: 'Text' }], from: 'Dir' } },
        { input: { id: 'a', op: [['c.md', '# C'], 'put!'], ty: [['Text', 'Text']], from: 'c' } },
        { output: { id: '2', op: [['# C'], 'write!'], ty: [['Text']], to: 'Dir:1:[c.md]', from: ':put!' } },
        { input: { id: '2', re: ['ok'], ty: ['Text'] } },
        { output: { id: 'a', re: ['#<:>'], ty: ['*'], to: 'c' } },
      ],
    });
  });

  it('write! with if: null creates an entry only if it is absent', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./tickets/*.md'], '$new'], ty: [['Text']], to: 'Dir' } },
        { input: { id: '1', re: ['#<Dir:1>', { path: '/tickets' }], ty: ['Dir', { path: 'Text' }], from: 'Dir' } },
        { input: { id: 'a', op: [['a.md', '# A'], 'create!'], ty: [['Text', 'Text']], from: 'c' } },
        { output: { id: '2', op: [['# A', { if: null }], 'write!'], ty: [['Text', { if: 'null' }]], to: 'Dir:1:[a.md]', from: ':create!' } },
        { input: { id: '2', re: ['conflict'], ty: ['Text'] } },
        { output: { id: 'a', re: ['conflict'], ty: ['Text'], to: 'c' } },
      ],
    });
  });

  it('a private function reads and writes an entry beside a lambda that captures its param', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./tickets/*.md'], '$new'], ty: [['Text']], to: 'Dir' } },
        { input: { id: '1', re: ['#<Dir:1>', { path: '/tickets' }], ty: ['Dir', { path: 'Text' }], from: 'Dir' } },
        { input: { id: 'a', test: { op: [['a.md', 'x'], '~unlist!'], ty: [['Text', 'Text']] }, from: 't' } },
        { output: { id: '2', op: 'read', to: 'Dir:1:[a.md]', from: ':~unlist!' } },
        { input: { id: '2', re: ['x\ny', 'v1'], ty: ['Text', 'Text'] } },
        { output: { id: '3', op: [['y'], 'write!'], ty: [['Text']], to: 'Dir:1:[a.md]', from: ':~unlist!:@3' } },
        { input: { id: '3', re: ['ok'], ty: ['Text'] } },
        { output: { id: 'a', re: ['#<:>'], ty: ['*'], to: 't' } },
      ],
    });
  });

  it('a lambda reads and writes an entry, and sends it delete!', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./tickets/*.md'], '$new'], ty: [['Text']], to: 'Dir' } },
        { input: { id: '1', re: ['#<Dir:1>', { path: '/tickets' }], ty: ['Dir', { path: 'Text' }], from: 'Dir' } },
        { input: { id: 'a', op: [[['a.md', 'zz.md']], 'bang!'], ty: [[['%t', 'List', ['Text']]]], from: 'c' } },
        { output: { id: '2', op: 'read', to: 'Dir:1:[a.md]', from: ':bang!:@0' } },
        { input: { id: '2', re: ['# A', 'v1'], ty: ['Text', 'Text'] } },
        { output: { id: '3', op: [['# A!'], 'write!'], ty: [['Text']], to: 'Dir:1:[a.md]', from: ':bang!:@0' } },
        { input: { id: '3', re: ['ok'], ty: ['Text'] } },
        { output: { id: '4', op: 'read', to: 'Dir:1:[zz.md]', from: ':bang!:@0' } },
        { input: { id: '4', re: [null, null], ty: ['null', 'null'] } },
        { output: { id: '5', op: [['none!'], 'write!'], ty: [['Text']], to: 'Dir:1:[zz.md]', from: ':bang!:@0' } },
        { input: { id: '5', re: ['ok'], ty: ['Text'] } },
        { output: { id: 'a', re: ['#<:>'], ty: ['*'], to: 'c' } },
        { input: { id: 'b', op: [['a.md'], 'clear!'], ty: [['Text']], from: 'c' } },
        { output: { id: '6', op: 'delete!', to: 'Dir:1:[a.md]', from: ':clear!:drop!' } },
        { input: { id: '6', re: ['ok'], ty: ['Text'] } },
        { output: { id: 'b', re: ['#<:>'], ty: ['*'], to: 'c' } },
      ],
    });
  });

  it('read, its parens dropped, gives an entry\'s text and version', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./tickets/*.md'], '$new'], ty: [['Text']], to: 'Dir' } },
        { input: { id: '1', re: ['#<Dir:1>', { path: '/tickets' }], ty: ['Dir', { path: 'Text' }], from: 'Dir' } },
        { input: { id: 'a', op: [['a.md'], 'raw'], ty: [['Text']], from: 'c' } },
        { output: { id: '2', op: 'read', to: 'Dir:1:[a.md]', from: ':raw' } },
        { input: { id: '2', re: ['# A', 'v1'], ty: ['Text', 'Text'] } },
        { output: { id: 'a', re: ['# A', 'v1'], ty: ['Text', 'Text'], to: 'c' } },
      ],
    });
  });

  it('delete! deletes an entry', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./tickets/*.md'], '$new'], ty: [['Text']], to: 'Dir' } },
        { input: { id: '1', re: ['#<Dir:1>', { path: '/tickets' }], ty: ['Dir', { path: 'Text' }], from: 'Dir' } },
        { input: { id: 'a', op: [['a.md'], 'drop!'], ty: [['Text']], from: 'c' } },
        { output: { id: '2', op: 'delete!', to: 'Dir:1:[a.md]', from: ':drop!' } },
        { input: { id: '2', re: ['ok'], ty: ['Text'] } },
        { output: { id: 'a', re: ['ok'], ty: ['Text'], to: 'c' } },
      ],
    });
  });

  it('a sub on an entry hears it as its type, and null once deleted', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./tickets/*.md'], '$new'], ty: [['Text']], to: 'Dir' } },
        { input: { id: '1', re: ['#<Dir:1>', { path: '/tickets' }], ty: ['Dir', { path: 'Text' }], from: 'Dir' } },
        { input: { id: 'a', op: [['a.md'], 'watch.'], ty: [['Text']], from: 'c' } },
        { output: { id: '2', op: '$sub', to: 'Dir:1:[a.md]:read', from: ':watch.' } },
        { input: { id: '2', re: ['# A', 'v1'], ty: ['Text', 'Text'] } },
        { input: { id: 'b', test: { get: '~last' }, from: 't' } },
        { output: { id: 'b', re: ['# A'], ty: ['Text'], to: 't' } },
        { input: { id: '2', re: [null, null], ty: ['null', 'null'] } },
        { input: { id: 'c', test: { get: '~last' }, from: 't' } },
        { output: { id: 'c', re: ['gone'], ty: ['Text'], to: 't' } },
      ],
    });
  });

  it('a sub on the Dir hears each entry that changes', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./tickets/*.md'], '$new'], ty: [['Text']], to: 'Dir' } },
        { input: { id: '1', re: ['#<Dir:1>', { path: '/tickets' }], ty: ['Dir', { path: 'Text' }], from: 'Dir' } },
        { input: { id: 'a', op: 'watch_all.', from: 'c' } },
        { output: { id: '2', op: '$sub.', to: 'Dir:1', from: ':watch_all.' } },
        { input: { id: '2', re: ['b.md', '# B'], ty: ['Text', 'Text'] } },
        { input: { id: 'b', test: { get: '~last' }, from: 't' } },
        { output: { id: 'b', re: ['b.md'], ty: ['Text'], to: 't' } },
      ],
    });
  });

  it('a sub on names hears the listing', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./tickets/*.md'], '$new'], ty: [['Text']], to: 'Dir' } },
        { input: { id: '1', re: ['#<Dir:1>', { path: '/tickets' }], ty: ['Dir', { path: 'Text' }], from: 'Dir' } },
        { input: { id: 'a', op: 'watch_names.', from: 'c' } },
        { output: { id: '2', op: '$sub', to: 'Dir:1:names', from: ':watch_names.' } },
        { input: { id: '2', re: [['a.md', 'b.md']], ty: [['%t', 'List', ['Text']]] } },
        { input: { id: 'b', test: { get: '~last' }, from: 't' } },
        { output: { id: 'b', re: ['a.md,b.md'], ty: ['Text'], to: 't' } },
      ],
    });
  });
});

describe('a Dir — compile errors', () => {
  it('an entry is read, written, subscribed to or sent a File call, not held', () => {
    expect(() => compileSource(`
      use Dir
      ds = Dir("./t/*.md")
      @go = (k Text) -> {
        f = ds[k]
        return f
      }
    `, { remotes })).toThrow("'ds[…]': a Dir's entry is read as its type");
  });

  it('its changes have no value now: only sub... takes them', () => {
    expect(() => compileSource(`
      use Dir
      ds = Dir("./t/*.md")
      @watch. = { sub ds, (k Text) -> {} }
    `, { remotes })).toThrow("'sub ds': a Dir's changes have no value now; 'sub... ds' hears each one");
  });
});
