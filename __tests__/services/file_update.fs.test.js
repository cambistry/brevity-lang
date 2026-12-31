import { createActor } from '../helpers.js';
import { document as FILE } from '../../wire/file.mjs';

// `<|` on a File of a type: an update that replaces every field uses nothing of what the
// File holds, so it is one unconditional write, with nothing read. (A File holds a type of one
// Text field, so its free update always replaces it; a declared `update` reads, updates and
// writes on the version read: file_views.fs.test.js.) The host is played by the test.

const script = `
  use File
  term Note(Text)
  note = File[Note]("./note")
  @replace! = { note <| "x" }
  @set! = (t Text) -> {
    if (t != "") {
      note <- Note(t)
    }
  }
`;
const remotes = [{ path: 'File', service: FILE }];

describe('<| on a File of a type', () => {
  it('replacing every field is one unconditional write', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: { $new: './note' }, ty: 'Text', to: 'File' } },
        { input: { id: '1', re: '#<File:1>', ty: 'File', fr: 'File' } },
        { input: { id: 'a', op: 'replace!', fr: 'c' } },
        { output: { id: '2', op: { '$set.': 'x' }, ty: 'Text', to: 'File:1', fr: ':replace!' } },
        { output: { id: 'a', re: '#<:>', ty: '*', to: 'c' } },
      ],
    });
  });
});

// A File of a type written in an `if` block: the same write as at a function's top level.
describe('<- on a File of a type, in an if block', () => {
  it('is its write', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: { $new: './note' }, ty: 'Text', to: 'File' } },
        { input: { id: '1', re: '#<File:1>', ty: 'File', fr: 'File' } },
        { input: { id: 'a', op: { 'set!': 'y' }, ty: 'Text', fr: 'c' } },
        { output: { id: '2', op: { '$set.': 'y' }, ty: 'Text', to: 'File:1', fr: ':set!:@0' } },
        { output: { id: 'a', re: '#<:>', ty: '*', to: 'c' } },
      ],
    });
  });
});
