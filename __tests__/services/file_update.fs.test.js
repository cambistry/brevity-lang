import { createActor } from '../helpers.js';
import { document as FILE } from '../../opre/file.mjs';

// `<|` on a File of a type: an update that replaces every field uses nothing of what the
// File holds, so it is one unconditional write, with nothing read. (A File holds a type of one
// Text field, so its free update always replaces it; a declared `update` reads, updates and
// writes on the version read: file_views.fs.test.js.) The host is played by the test.

const script = `
  use File
  type Note(Text)
  note = File[Note]("./note")
  @replace! = { note <| "x" }
`;
const remotes = [{ path: 'File', service: FILE }];

describe('<| on a File of a type', () => {
  it('replacing every field is one unconditional write', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { output: { id: '1', op: [['./note'], '$new'], ty: [['Text']], to: 'File' } },
        { input: { id: '1', re: ['#<File:1>'], ty: ['File'], from: 'File' } },
        { input: { id: 'a', op: 'replace!', from: 'c' } },
        { output: { id: '2', op: [['x'], '$set.'], ty: [['Text']], to: 'File:1', from: ':replace!' } },
        { output: { id: 'a', re: ['#<:>'], ty: ['*'], to: 'c' } },
      ],
    });
  });
});
