import { createActor } from '../helpers.js';
import { document as FILE } from '../../plover/file.mjs';

// A File read as Text in a lambda's body reads it, as in a handler: one the lambda makes, called
// in place or bound to a name, and one it captures. The host is played by the test.

const script = `
  use File
  @handler = {
    f = File("./one.txt")
    t Text = f
    return t
  }
  @lambda = {
    return List.map(["one.txt"], (n Text) -> {
      f = File("./#{n}")
      t Text = f
      return t
    })
  }
  @bound = {
    g = (n Text) -> {
      f = File("./#{n}")
      t Text = f
      return t
    }
    return g("one.txt")
  }
  @captured = {
    f = File("./one.txt")
    return List.map(["x"], (n Text) -> {
      t Text = f
      return t
    })
  }
`;
const remotes = [{ path: 'File', service: FILE }];

describe('a File read as Text in a lambda', () => {
  it('reads it, as in a handler: made in it, bound, or captured', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: 'h', op: 'handler', fr: 'c' } },
        { output: { id: '1', op: { $new: './one.txt' }, ty: 'Text', to: 'File', fr: ':handler' } },
        { input: { id: '1', re: '#<File:1>', ty: 'File', fr: 'File' } },
        { output: { id: '2', op: { $as: 'Text' }, ty: 'Type', to: 'File:1', fr: ':handler' } },
        { input: { id: '2', re: 'one', ty: 'Text' } },
        { output: { id: 'h', re: 'one', ty: 'Text', to: 'c' } },
        { input: { id: 'a', op: 'lambda', fr: 'c' } },
        { output: { id: '3', op: { $new: './one.txt' }, ty: 'Text', to: 'File', fr: ':lambda:@0' } },
        { input: { id: '3', re: '#<File:2>', ty: 'File', fr: 'File' } },
        { output: { id: '4', op: { $as: 'Text' }, ty: 'Type', to: 'File:2', fr: ':lambda:@0' } },
        { input: { id: '4', re: 'one', ty: 'Text' } },
        { output: { id: 'a', re: 'one', ty: ['%t', 'List', 'Text'], to: 'c' } },
        { input: { id: 'b', op: 'bound', fr: 'c' } },
        { output: { id: '5', op: { $new: './one.txt' }, ty: 'Text', to: 'File', fr: ':bound:g' } },
        { input: { id: '5', re: '#<File:3>', ty: 'File', fr: 'File' } },
        { output: { id: '6', op: { $as: 'Text' }, ty: 'Type', to: 'File:3', fr: ':bound:g' } },
        { input: { id: '6', re: 'one', ty: 'Text' } },
        { output: { id: 'b', re: 'one', ty: 'Text', to: 'c' } },
        { input: { id: 'c', op: 'captured', fr: 'c' } },
        { output: { id: '7', op: { $new: './one.txt' }, ty: 'Text', to: 'File', fr: ':captured' } },
        { input: { id: '7', re: '#<File:4>', ty: 'File', fr: 'File' } },
        { output: { id: '8', op: { $as: 'Text' }, ty: 'Type', to: 'File:4', fr: ':captured:@0' } },
        { input: { id: '8', re: 'one', ty: 'Text' } },
        { output: { id: 'c', re: 'one', ty: ['%t', 'List', 'Text'], to: 'c' } },
      ],
    });
  });
});
