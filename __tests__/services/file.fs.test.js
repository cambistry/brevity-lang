import { compileSource, createActor } from '../helpers.js';
import { document as FILE } from '../../opre/file.mjs';

// `File` is a service of the host (notes/file-and-dir-are-host-services-2026-11-29.md):
// `File(path)` asks the host for the representative of that path, and every use is a
// message to it. The host is played here by the test, with File's own document; opre's
// is tested in __tests__/opre/files. Each target only sends the messages.

const script = `
  use File
  config = File("./config.json")
  last *Text = ""
  @text = {
    t Text = config
    return t
  }
  @read = {
    text, version = config.read()
    return text, version
  }
  @read_bare = {
    text, version = config.read
    return text, version
  }
  @meta = {
    :modified, :path = config
    return modified, path
  }
  @put! = { config <- "{}" }
  @put_if! = (v Text) -> {
    r Text = config.write!("{}", if: v)
    return r
  }
  @watch. = { sub config.read, (t Text | null, v Text | null) -> { last <- t ?? "" } }
  @last = {
    t Text = last
    return t
  }
`;
const remotes = [{ path: 'File', service: FILE }];
describe('a File, through the host', () => {
  it('is made by the host, and read as its Text', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./config.json'], '$new'], ty: [['Text']], to: 'File' } },
        { input: { id: '1', re: ['#<File:1>'], ty: ['File'], from: 'File' } },
        { input: { id: 'a', op: 'text', from: 'c' } },
        { output: { id: '2', op: ['Text', '$as'], to: 'File:1', from: ':text' } },
        { input: { id: '2', re: ['{"a":1}'], ty: ['Text'] } },
        { output: { id: 'a', re: ['{"a":1}'], ty: ['Text'], to: 'c' } },
      ],
    });
  });

  // A file's Text is NFC as it arrives (notes/text-normalization-2026-12-02.md).
  it('its Text arrives composed', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./config.json'], '$new'], ty: [['Text']], to: 'File' } },
        { input: { id: '1', re: ['#<File:1>'], ty: ['File'], from: 'File' } },
        { input: { id: 'a', op: 'text', from: 'c' } },
        { output: { id: '2', op: ['Text', '$as'], to: 'File:1', from: ':text' } },
        { input: { id: '2', re: ['cafe\u0301'], ty: ['Text'] } },
        { output: { id: 'a', re: ['caf\u00e9'], ty: ['Text'], to: 'c' } },
      ],
    });
  });

  it('read, its parens dropped, is the same call', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./config.json'], '$new'], ty: [['Text']], to: 'File' } },
        { input: { id: '1', re: ['#<File:1>'], ty: ['File'], from: 'File' } },
        { input: { id: 'a', op: 'read_bare', from: 'c' } },
        { output: { id: '2', op: 'read', to: 'File:1', from: ':read_bare' } },
        { input: { id: '2', re: ['{}', 'v1'], ty: ['Text', 'Text'] } },
        { output: { id: 'a', re: ['{}', 'v1'], ty: ['Text', 'Text'], to: 'c' } },
      ],
    });
  });

  it('read gives its text and version, null for a missing file', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./config.json'], '$new'], ty: [['Text']], to: 'File' } },
        { input: { id: '1', re: ['#<File:1>'], ty: ['File'], from: 'File' } },
        { input: { id: 'a', op: 'read', from: 'c' } },
        { output: { id: '2', op: 'read', to: 'File:1', from: ':read' } },
        { input: { id: '2', re: [null, null], ty: ['null', 'null'] } },
        { output: { id: 'a', re: [null, null], ty: ['null', 'null'], to: 'c' } },
      ],
    });
  });

  it('its metadata is read by name', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./config.json'], '$new'], ty: [['Text']], to: 'File' } },
        { input: { id: '1', re: ['#<File:1>'], ty: ['File'], from: 'File' } },
        { input: { id: 'a', op: 'meta', from: 'c' } },
        { output: { id: '2', op: 'modified', to: 'File:1', from: ':meta' } },
        { input: { id: '2', re: ['2026-11-29T10:00:00.000Z'], ty: ['Text'] } },
        { output: { id: '3', op: 'path', to: 'File:1', from: ':meta' } },
        { input: { id: '3', re: ['/config.json'], ty: ['Text'] } },
        { output: { id: 'a', re: ['2026-11-29T10:00:00.000Z', '/config.json'], ty: ['Text', 'Text'], to: 'c' } },
      ],
    });
  });

  it('<- is one unconditional write of its whole text', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./config.json'], '$new'], ty: [['Text']], to: 'File' } },
        { input: { id: '1', re: ['#<File:1>'], ty: ['File'], from: 'File' } },
        { input: { id: 'a', op: 'put!', from: 'c' } },
        { output: { id: '2', op: [['{}'], '$set'], ty: [['Text']], to: 'File:1', from: ':put!' } },
        { output: { id: 'a', re: ['#<:>'], ty: ['*'], to: 'c' } },
      ],
    });
  });

  it('write! writes on condition that the version is the one given', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./config.json'], '$new'], ty: [['Text']], to: 'File' } },
        { input: { id: '1', re: ['#<File:1>'], ty: ['File'], from: 'File' } },
        { input: { id: 'a', op: [['v1'], 'put_if!'], ty: [['Text']], from: 'c' } },
        { output: { id: '2', op: [['{}', { if: 'v1' }], 'write!'], ty: [['Text', { if: 'Text' }]], to: 'File:1', from: ':put_if!' } },
        { input: { id: '2', re: ['conflict'], ty: ['Text'] } },
        { output: { id: 'a', re: ['conflict'], ty: ['Text'], to: 'c' } },
      ],
    });
  });

  it('a sub on read sees each change', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./config.json'], '$new'], ty: [['Text']], to: 'File' } },
        { input: { id: '1', re: ['#<File:1>'], ty: ['File'], from: 'File' } },
        { input: { id: 'a', op: 'watch.', from: 'c' } },
        { output: { id: '2', op: '$sub', to: 'File:1:read', from: ':watch.' } },
        { input: { id: '2', re: ['one', 'v1'], ty: ['Text', 'Text'] } },
        { input: { id: '2', re: ['two', 'v2'], ty: ['Text', 'Text'] } },
        { input: { id: 'b', op: 'last', from: 'c' } },
        { output: { id: 'b', re: ['two'], ty: ['Text'], to: 'c' } },
      ],
    });
  });
});

describe('a File bound in a function', () => {
  const local = `
    use File
    @go! = {
      f = File("../notes.txt")
      f <- "a"
      :path = f
      return path
    }
  `;

  it('is written and asked as one bound at the file level is', async () => {
    await createActor(local, {
      compileOptions: { remotes },
      expects: [
        { input: { id: 'a', op: 'go!', from: 'c' } },
        { output: { id: '1', op: [['../notes.txt'], '$new'], ty: [['Text']], to: 'File', from: ':go!' } },
        { input: { id: '1', re: ['#<File:2>'], ty: ['File'], from: 'File' } },
        { output: { id: '2', op: [['a'], '$set'], ty: [['Text']], to: 'File:2', from: ':go!' } },
        { output: { id: '3', op: 'path', to: 'File:2', from: ':go!' } },
        { input: { id: '3', re: ['/notes.txt'], ty: ['Text'] } },
        { output: { id: 'a', re: ['/notes.txt'], to: 'c' } },
      ],
    });
  });

  it('a destructure of a File names its members', () => {
    expect(() => compileSource(`
      use File
      @go = {
        f = File("./x.txt")
        text, :path = f
        return text
      }
    `, { remotes })).toThrow("A destructure of 'f', a File, names its members: ':name = f'");
  });
});

// A File is an actor: replied, it goes as its address, typed with its class, whether held in
// a cell, bound in a function, or made in place.
describe('a File replied', () => {
  const script = `
    use File
    config = File("./config.json")
    @where = () -> config
    @local = {
      f = File("./config.json")
      return f
    }
    @rooted = () -> File("/config.json")
  `;

  it('from a cell, as its address', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./config.json'], '$new'], ty: [['Text']], to: 'File' } },
        { input: { id: '1', re: ['#<File:1>'], ty: ['File'], from: 'File' } },
        { input: { id: 'a', op: 'where', from: 'c' } },
        { output: { id: 'a', re: ['#<File:1>'], ty: ['File'], to: 'c' } },
      ],
    });
  });

  it('from a local, as its address', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./config.json'], '$new'], ty: [['Text']], to: 'File' } },
        { input: { id: '1', re: ['#<File:1>'], ty: ['File'], from: 'File' } },
        { input: { id: 'a', op: 'local', from: 'c' } },
        { output: { id: '2', op: [['./config.json'], '$new'], ty: [['Text']], to: 'File', from: ':local' } },
        { input: { id: '2', re: ['#<File:1>'], ty: ['File'], from: 'File', to: ':local' } },
        { output: { id: 'a', re: ['#<File:1>'], ty: ['File'], to: 'c' } },
      ],
    });
  });

  it('made in place, as its address', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./config.json'], '$new'], ty: [['Text']], to: 'File' } },
        { input: { id: '1', re: ['#<File:1>'], ty: ['File'], from: 'File' } },
        { input: { id: 'a', op: 'rooted', from: 'c' } },
        { output: { id: '2', op: [['/config.json'], '$new'], ty: [['Text']], to: 'File', from: ':rooted' } },
        { input: { id: '2', re: ['#<File:2>'], ty: ['File'], from: 'File', to: ':rooted' } },
        { output: { id: 'a', re: ['#<File:2>'], ty: ['File'], to: 'c' } },
      ],
    });
  });
});
