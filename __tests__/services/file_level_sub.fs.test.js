import { createActor } from '../helpers.js';
import { document as FILE } from '../../opre/file.mjs';

// A File made at file level is there for what follows it at file level: a `sub` on it
// waits for the host's reply to its `$new`, then subscribes to the File it names
// (kanban/bv/model/lists.bv watches its columns file so). The host is played by the test.

const script = `
  use File
  config = File("./config.json")
  last *Text = ""
  sub config.read, (t Text | null, v Text | null) -> { last <- t ?? "" }
`;
const remotes = [{ path: 'File', service: FILE }];

describe('a sub at file level on a File made there', () => {
  it('subscribes once the File is made, and hears each change', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: ['./config.json', '$new'], ty: ['Text'], to: 'File' } },
        { input: { id: '1', re: '#<File:1>', ty: 'File', from: 'File' } },
        { output: { id: '2', op: '$sub', to: 'File:1:read' } },
        { input: { id: '2', re: ['one', 'v1'], ty: ['Text', 'Text'] } },
        { input: { id: '2', re: ['two', 'v2'], ty: ['Text', 'Text'] } },
        { input: { id: 'b', test: { get: '~last' }, from: 't' } },
        { output: { id: 'b', re: 'two', ty: 'Text', to: 't' } },
      ],
    });
  });
});

// A function of the file that reads it, called at file level, waits for it so too
// (kanban/bv/__main__.bv's `start!`, through `gitted`).
const called = `
  use File
  config = File("./config.json")
  last *Text = ""
  load! = {
    t, v = config.read
    last <- t ?? ""
  }
  load!
`;

describe('a function called at file level reading a File made there', () => {
  it('reads it once the File is made', async () => {
    await createActor(called, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: ['./config.json', '$new'], ty: ['Text'], to: 'File' } },
        { input: { id: '1', re: '#<File:1>', ty: 'File', from: 'File' } },
        { output: { id: '2', op: 'read', to: 'File:1', from: ':~load!' } },
        { input: { id: '2', re: ['one', 'v1'], ty: ['Text', 'Text'] } },
        { input: { id: 'b', test: { get: '~last' }, from: 't' } },
        { output: { id: 'b', re: 'one', ty: 'Text', to: 't' } },
      ],
    });
  });
});
