import { createActor } from '../helpers.js';
import { document as FILE } from '../../wire/file.mjs';

// `File` is a service of the host (notes/file-and-dir-are-host-services-2026-11-29.md):
// `File(path)` asks the host for the representative of that path, and every use is a
// message to it. The host is played here by the test, with File's own document; wire's
// is tested in __tests__/wire/files. Each target only sends the messages.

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
  @putIn! = (t Text) -> {
    if (t != "") {
      config <- t
    }
  }
  @put_if! = (v Text) -> {
    r Text = config.write!("{}", if: v)
    return r
  }
  @watch. = { sub config.read, (t Text | null, v Text | null) -> { last <- t ?? "" } }
  @where = () -> config
  @local = {
    f = File("./config.json")
    return f
  }
  @rooted = () -> File("/config.json")
`;
const remotes = [{ path: 'File', service: FILE }];
describe('a File, through the host', () => {
  it('is made by the host, and read as its Text', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: { $new: './config.json' }, ty: 'Text', to: 'File' } },
        { input: { id: '1', re: '#<File:1>', ty: 'File', fr: 'File' } },
        { input: { id: 'a', op: 'text', fr: 'c' } },
        { output: { id: '2', op: { $as: 'Text' }, ty: 'Type', to: 'File:1', fr: ':text' } },
        { input: { id: '2', re: '{"a":1}', ty: 'Text' } },
        { output: { id: 'a', re: '{"a":1}', ty: 'Text', to: 'c' } },
      ],
    });
  });

  // A file's Text is NFC as it arrives (notes/text-normalization-2026-12-02.md).
  it('its Text arrives composed', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: { $new: './config.json' }, ty: 'Text', to: 'File' } },
        { input: { id: '1', re: '#<File:1>', ty: 'File', fr: 'File' } },
        { input: { id: 'a', op: 'text', fr: 'c' } },
        { output: { id: '2', op: { $as: 'Text' }, ty: 'Type', to: 'File:1', fr: ':text' } },
        { input: { id: '2', re: 'cafe\u0301', ty: 'Text' } },
        { output: { id: 'a', re: 'caf\u00e9', ty: 'Text', to: 'c' } },
      ],
    });
  });

  it('read, its parens dropped, is the same call', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: { $new: './config.json' }, ty: 'Text', to: 'File' } },
        { input: { id: '1', re: '#<File:1>', ty: 'File', fr: 'File' } },
        { input: { id: 'a', op: 'read_bare', fr: 'c' } },
        { output: { id: '2', op: 'read', to: 'File:1', fr: ':read_bare' } },
        { input: { id: '2', re: ['{}', 'v1'], ty: ['Text', 'Text'] } },
        { output: { id: 'a', re: ['{}', 'v1'], ty: ['Text', 'Text'], to: 'c' } },
      ],
    });
  });

  it('read gives its text and version, null for a missing file', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: { $new: './config.json' }, ty: 'Text', to: 'File' } },
        { input: { id: '1', re: '#<File:1>', ty: 'File', fr: 'File' } },
        { input: { id: 'a', op: 'read', fr: 'c' } },
        { output: { id: '2', op: 'read', to: 'File:1', fr: ':read' } },
        { input: { id: '2', re: [null, null], ty: ['null', 'null'] } },
        { output: { id: 'a', re: [null, null], ty: ['null', 'null'], to: 'c' } },
      ],
    });
  });

  it('its metadata is read by name', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: { $new: './config.json' }, ty: 'Text', to: 'File' } },
        { input: { id: '1', re: '#<File:1>', ty: 'File', fr: 'File' } },
        { input: { id: 'a', op: 'meta', fr: 'c' } },
        { output: { id: '2', op: 'modified', to: 'File:1', fr: ':meta' } },
        { input: { id: '2', re: '2026-11-29T10:00:00.000Z', ty: 'Text' } },
        { output: { id: '3', op: 'path', to: 'File:1', fr: ':meta' } },
        { input: { id: '3', re: '/config.json', ty: 'Text' } },
        { output: { id: 'a', re: ['2026-11-29T10:00:00.000Z', '/config.json'], ty: ['Text', 'Text'], to: 'c' } },
      ],
    });
  });

  it('<- is one unconditional write of its whole text', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: { $new: './config.json' }, ty: 'Text', to: 'File' } },
        { input: { id: '1', re: '#<File:1>', ty: 'File', fr: 'File' } },
        { input: { id: 'a', op: 'put!', fr: 'c' } },
        { output: { id: '2', op: { '$set.': '{}' }, ty: 'Text', to: 'File:1', fr: ':put!' } },
        { output: { id: 'a', re: '#<:>', ty: '*', to: 'c' } },
      ],
    });
  });

  // An `if` block sends from its own scope (src/fn_arms.js).
  it('<- in an if block is the same write', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: { $new: './config.json' }, ty: 'Text', to: 'File' } },
        { input: { id: '1', re: '#<File:1>', ty: 'File', fr: 'File' } },
        { input: { id: 'a', op: { 'putIn!': 'x' }, ty: 'Text', fr: 'c' } },
        { output: { id: '2', op: { '$set.': 'x' }, ty: 'Text', to: 'File:1', fr: ':putIn!:@0' } },
        { output: { id: 'a', re: '#<:>', ty: '*', to: 'c' } },
      ],
    });
  });

  it('write! writes on condition that the version is the one given', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: { $new: './config.json' }, ty: 'Text', to: 'File' } },
        { input: { id: '1', re: '#<File:1>', ty: 'File', fr: 'File' } },
        { input: { id: 'a', op: { 'put_if!': 'v1' }, ty: 'Text', fr: 'c' } },
        { output: { id: '2', op: { 'write!': ['{}', { if: 'v1' }] }, ty: ['Text', { if: 'Text' }], to: 'File:1', fr: ':put_if!' } },
        { input: { id: '2', re: 'conflict', ty: 'Text' } },
        { output: { id: 'a', re: 'conflict', ty: 'Text', to: 'c' } },
      ],
    });
  });

  it('a sub on read sees each change', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: { $new: './config.json' }, ty: 'Text', to: 'File' } },
        { input: { id: '1', re: '#<File:1>', ty: 'File', fr: 'File' } },
        { input: { id: 'a', op: 'watch.', fr: 'c' } },
        { output: { id: '2', op: '$sub', to: 'File:1:read', fr: ':watch.' } },
        { input: { id: '2', re: ['one', 'v1'], ty: ['Text', 'Text'] } },
        { input: { id: '2', re: ['two', 'v2'], ty: ['Text', 'Text'] } },
        { input: { id: 'b', test: { get: '~last' }, fr: 't' } },
        { output: { id: 'b', re: 'two', ty: 'Text', to: 't' } },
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
        { input: { id: 'a', op: 'go!', fr: 'c' } },
        { output: { id: '1', op: { $new: '../notes.txt' }, ty: 'Text', to: 'File', fr: ':go!' } },
        { input: { id: '1', re: '#<File:2>', ty: 'File', fr: 'File' } },
        { output: { id: '2', op: { '$set.': 'a' }, ty: 'Text', to: 'File:2', fr: ':go!' } },
        { output: { id: '3', op: 'path', to: 'File:2', fr: ':go!' } },
        { input: { id: '3', re: '/notes.txt', ty: 'Text' } },
        { output: { id: 'a', re: '/notes.txt', ty: 'Text', to: 'c' } },
      ],
    });
  });
});

// A File is an actor: replied, it goes as its address, typed with its class, whether held in
// a cell, bound in a function, or made in place.
describe('a File replied', () => {
  it('from a cell, as its address', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: { $new: './config.json' }, ty: 'Text', to: 'File' } },
        { input: { id: '1', re: '#<File:1>', ty: 'File', fr: 'File' } },
        { input: { id: 'a', op: 'where', fr: 'c' } },
        { output: { id: 'a', re: '#<File:1>', ty: 'File', to: 'c' } },
      ],
    });
  });

  it('from a local, as its address', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: { $new: './config.json' }, ty: 'Text', to: 'File' } },
        { input: { id: '1', re: '#<File:1>', ty: 'File', fr: 'File' } },
        { input: { id: 'a', op: 'local', fr: 'c' } },
        { output: { id: '2', op: { $new: './config.json' }, ty: 'Text', to: 'File', fr: ':local' } },
        { input: { id: '2', re: '#<File:1>', ty: 'File', fr: 'File', to: ':local' } },
        { output: { id: 'a', re: '#<File:1>', ty: 'File', to: 'c' } },
      ],
    });
  });

  it('made in place, as its address', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: { $new: './config.json' }, ty: 'Text', to: 'File' } },
        { input: { id: '1', re: '#<File:1>', ty: 'File', fr: 'File' } },
        { input: { id: 'a', op: 'rooted', fr: 'c' } },
        { output: { id: '2', op: { $new: '/config.json' }, ty: 'Text', to: 'File', fr: ':rooted' } },
        { input: { id: '2', re: '#<File:2>', ty: 'File', fr: 'File', to: ':rooted' } },
        { output: { id: 'a', re: '#<File:2>', ty: 'File', to: 'c' } },
      ],
    });
  });
});
