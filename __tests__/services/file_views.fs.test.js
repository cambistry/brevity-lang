import { compileSource, createActor } from '../helpers.js';
import { document as FILE } from '../../opre/file.mjs';

// `File[C](path)`: the File's address, typed with what it holds
// (notes/file-views-and-codecs-2026-11-27.md, notes/type-view-chains-2026-11-29.md). Each use
// is lowered on the program's side through C: a read reads the File and reads its text as a
// C; a write of a part reads, puts, and writes back on condition the version hasn't moved,
// failing with `conflict` when it has; a whole write is one unconditional write. The host is
// played by the test, with File's own document.

const script = `
  use File
  type Lines(Text) {
    as List[Text] = (ls) -> {
      t Text = ls
      Text.split(t, "\\n")
    }
    lines = (ls Lines) -> {
      t Text = ls
      Text.lines(t)
    }
    set lines = (ls Lines, xs List[Text]) -> Lines(List.join(xs, "\\n"))
    from = (xs List[Text]) -> Lines(List.join(xs, "\\n"))
    update = (ls Lines, line: Text) -> {
      t Text = ls
      Lines("#{t}\\n#{line}")
    }
  }
  columns = File[Lines]("./columns")
  last *Text = ""
  @specs = {
    specs List[Text] = columns
    return specs
  }
  @raw = {
    raw Text = columns
    return raw
  }
  @lines = {
    xs List[Text] = columns.lines
    return xs
  }
  @set_lines! = { columns.lines <- ["x", "y"] }
  @bang! = { columns.lines!(["z"]) }
  @whole! = { columns <- Lines.from(["w"]) }
  @append! = { columns <| line: "z" }
  @snap = {
    ls, :modified = columns
    xs List[Text] = ls
    return xs, modified
  }
  @watch. = { sub columns, (xs List[Text]) -> { last <- List.join(xs, ",") } }
  @last = {
    t Text = last
    return t
  }
`;
const remotes = [{ path: 'File', service: FILE }];

describe('a File of a type', () => {
  it('a typed bind reads its content through the type', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./columns'], '$new'], ty: [['Text']], to: 'File' } },
        { input: { id: '1', re: ['#<File:1>'], ty: ['File'], from: 'File' } },
        { input: { id: 'a', op: 'specs', from: 'c' } },
        { output: { id: '2', op: 'read', to: 'File:1', from: ':specs' } },
        { input: { id: '2', re: ['a\nb', 'v1'], ty: ['Text', 'Text'] } },
        { output: { id: 'a', re: [['a', 'b']], ty: [['%t', 'List', ['Text']]], to: 'c' } },
      ],
    });
  });

  it('read as Text, it is the stored text', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./columns'], '$new'], ty: [['Text']], to: 'File' } },
        { input: { id: '1', re: ['#<File:1>'], ty: ['File'], from: 'File' } },
        { input: { id: 'a', op: 'raw', from: 'c' } },
        { output: { id: '2', op: 'read', to: 'File:1', from: ':raw' } },
        { input: { id: '2', re: ['a\nb', 'v1'], ty: ['Text', 'Text'] } },
        { output: { id: 'a', re: ['a\nb'], ty: ['Text'], to: 'c' } },
      ],
    });
  });

  it('a view of it is read through its get', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./columns'], '$new'], ty: [['Text']], to: 'File' } },
        { input: { id: '1', re: ['#<File:1>'], ty: ['File'], from: 'File' } },
        { input: { id: 'a', op: 'lines', from: 'c' } },
        { output: { id: '2', op: 'read', to: 'File:1', from: ':lines' } },
        { input: { id: '2', re: ['a\nb', 'v1'], ty: ['Text', 'Text'] } },
        { output: { id: 'a', re: [['a', 'b']], ty: [['%t', 'List', ['Text']]], to: 'c' } },
      ],
    });
  });

  it('<- on a view is read, put, then a write on condition of the version read', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./columns'], '$new'], ty: [['Text']], to: 'File' } },
        { input: { id: '1', re: ['#<File:1>'], ty: ['File'], from: 'File' } },
        { input: { id: 'a', op: 'set_lines!', from: 'c' } },
        { output: { id: '2', op: 'read', to: 'File:1', from: ':set_lines!' } },
        { input: { id: '2', re: ['a\nb', 'v1'], ty: ['Text', 'Text'] } },
        { output: { id: '3', op: [['x\ny', { if: 'v1' }], 'write!'], ty: [['Text', { if: 'Text' }]], to: 'File:1', from: ':set_lines!' } },
        { input: { id: '3', re: ['ok'], ty: ['Text'] } },
        { output: { id: 'a', re: ['#<:>'], ty: ['*'], to: 'c' } },
      ],
    });
  });

  it('the automatic ! writes the same way', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./columns'], '$new'], ty: [['Text']], to: 'File' } },
        { input: { id: '1', re: ['#<File:1>'], ty: ['File'], from: 'File' } },
        { input: { id: 'a', op: 'bang!', from: 'c' } },
        { output: { id: '2', op: 'read', to: 'File:1', from: ':bang!' } },
        { input: { id: '2', re: ['a\nb', 'v1'], ty: ['Text', 'Text'] } },
        { output: { id: '3', op: [['z', { if: 'v1' }], 'write!'], ty: [['Text', { if: 'Text' }]], to: 'File:1', from: ':bang!' } },
        { input: { id: '3', re: ['ok'], ty: ['Text'] } },
        { output: { id: 'a', re: ['#<:>'], ty: ['*'], to: 'c' } },
      ],
    });
  });

  it('a write whose version has moved fails with conflict', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./columns'], '$new'], ty: [['Text']], to: 'File' } },
        { input: { id: '1', re: ['#<File:1>'], ty: ['File'], from: 'File' } },
        { input: { id: 'a', op: 'set_lines!', from: 'c' } },
        { output: { id: '2', op: 'read', to: 'File:1', from: ':set_lines!' } },
        { input: { id: '2', re: ['a\nb', 'v1'], ty: ['Text', 'Text'] } },
        { output: { id: '3', op: [['x\ny', { if: 'v1' }], 'write!'], ty: [['Text', { if: 'Text' }]], to: 'File:1', from: ':set_lines!' } },
        { input: { id: '3', re: ['conflict'], ty: ['Text'] } },
        { output: { id: 'a', ex: { 'set_lines!': 'conflict' }, to: 'c' } },
      ],
    });
  });

  it('<| updates its content through the type, a write on condition of the version read', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./columns'], '$new'], ty: [['Text']], to: 'File' } },
        { input: { id: '1', re: ['#<File:1>'], ty: ['File'], from: 'File' } },
        { input: { id: 'a', op: 'append!', from: 'c' } },
        { output: { id: '2', op: 'read', to: 'File:1', from: ':append!' } },
        { input: { id: '2', re: ['a\nb', 'v1'], ty: ['Text', 'Text'] } },
        { output: { id: '3', op: [['a\nb\nz', { if: 'v1' }], 'write!'], ty: [['Text', { if: 'Text' }]], to: 'File:1', from: ':append!' } },
        { input: { id: '3', re: ['ok'], ty: ['Text'] } },
        { output: { id: 'a', re: ['#<:>'], ty: ['*'], to: 'c' } },
      ],
    });
  });

  it('<- of a whole value is one unconditional write of its text', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./columns'], '$new'], ty: [['Text']], to: 'File' } },
        { input: { id: '1', re: ['#<File:1>'], ty: ['File'], from: 'File' } },
        { input: { id: 'a', op: 'whole!', from: 'c' } },
        { output: { id: '2', op: [['w'], '$set'], ty: [['Text']], to: 'File:1', from: ':whole!' } },
        { output: { id: 'a', re: ['#<:>'], ty: ['*'], to: 'c' } },
      ],
    });
  });

  it('a destructure reads its content and its metadata', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./columns'], '$new'], ty: [['Text']], to: 'File' } },
        { input: { id: '1', re: ['#<File:1>'], ty: ['File'], from: 'File' } },
        { input: { id: 'a', op: 'snap', from: 'c' } },
        { output: { id: '2', op: 'read', to: 'File:1', from: ':snap' } },
        { input: { id: '2', re: ['a\nb', 'v1'], ty: ['Text', 'Text'] } },
        { output: { id: '3', op: 'modified', to: 'File:1', from: ':snap' } },
        { input: { id: '3', re: ['2026-11-29T10:00:00.000Z'], ty: ['Text'] } },
        { output: { id: 'a', re: [['a', 'b'], '2026-11-29T10:00:00.000Z'], ty: [['%t', 'List', ['Text']], 'Text'], to: 'c' } },
      ],
    });
  });

  it('a sub reads each change through the type', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./columns'], '$new'], ty: [['Text']], to: 'File' } },
        { input: { id: '1', re: ['#<File:1>'], ty: ['File'], from: 'File' } },
        { input: { id: 'a', op: 'watch.', from: 'c' } },
        { output: { id: '2', op: '$sub', to: 'File:1:read', from: ':watch.' } },
        { input: { id: '2', re: ['a\nb', 'v1'], ty: ['Text', 'Text'] } },
        { input: { id: '2', re: ['p\nq', 'v2'], ty: ['Text', 'Text'] } },
        { input: { id: 'b', op: 'last', from: 'c' } },
        { output: { id: 'b', re: ['p,q'], ty: ['Text'], to: 'c' } },
      ],
    });
  });
});

describe('a File of a type — compile errors', () => {
  it('a File holds a type of one Text field', () => {
    expect(() => compileSource(`
      use File
      type Pair(a: Text, b: Text)
      p = File[Pair]("./p")
      @go = () -> 1
    `, { remotes })).toThrow("'File[Pair]': a File holds Text, so its type is one of one Text field, as 'type Lines(Text)'");
  });

  it('a list is not what a File holds', () => {
    expect(() => compileSource(`
      use File
      p = File[List[Text]]("./p")
      @go = () -> 1
    `, { remotes })).toThrow("'File[List[Text]]': a File holds Text, so its type is one of one Text field, as 'type Lines(Text)'");
  });

  it('the type of what it holds is given to a service\'s construction', () => {
    expect(() => compileSource(`
      type Lines(Text)
      mk = (t Text) -> t
      p = mk[Lines]("./p")
      @go = () -> 1
    `)).toThrow("'mk[Lines](…)': a type of what it holds is given to the construction of a service, as 'File[Lines](…)'");
  });

  it('the type is followed by the construction\'s args', () => {
    expect(() => compileSource(`
      use File
      type Lines(Text)
      p = File[Lines]
      @go = () -> 1
    `, { remotes })).toThrow("'File[Lines]' is a construction: its args follow, 'File[Lines](…)'");
  });
});
