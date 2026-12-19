import { createActor, expectActorBehavior } from '../helpers.js';
import { document as FILE } from '../../opre/file.mjs';

// An actor a function returns, bound to Text, is asked for its Text (`$as`), as one made in place:
// in a handler, a lambda and a class's function, by a local function or the file's; and one a
// function is given, typed as the File it is. The host is played by the test.

const script = `
  use File
  open = (n Text) -> File("./#{n}")
  Reader = *() -> {
    make = (n Text) -> File("./#{n}")
    @read = (n Text) -> {
      f = make(n)
      t Text = f
      return t
    }
  }
  r = Reader()
  @handler = {
    mk = (n Text) -> File("./#{n}")
    f = mk("one.txt")
    t Text = f
    return t
  }
  @fileFn = {
    f = open("one.txt")
    t Text = f
    return t
  }
  @lambda = {
    return List.map(["one.txt"], (n Text) -> {
      f = open(n)
      t Text = f
      return t
    })
  }
  @inClass = {
    t Text = r.read("one.txt")
    return t
  }
  asText = (f File) -> {
    t Text = f
    return t
  }
  @param = {
    f = open("one.txt")
    return asText(f)
  }
`;
const remotes = [{ path: 'File', service: FILE }];

describe('an actor a function returns, bound to Text', () => {
  it('is asked for its Text: in a handler, a lambda and a class\'s function; given to a File param', async () => {
    const actor = await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: 'h', op: 'handler', fr: 'c' } },
        { output: { id: '1', op: { $new: './one.txt' }, ty: 'Text', to: 'File', fr: ':handler:mk' } },
        { input: { id: '1', re: '#<File:1>', ty: 'File', fr: 'File' } },
        { output: { id: '2', op: { $as: 'Text' }, ty: 'Type', to: 'File:1', fr: ':handler' } },
        { input: { id: '2', re: 'one', ty: 'Text' } },
        { output: { id: 'h', re: 'one', ty: 'Text', to: 'c' } },
        { input: { id: 'f', op: 'fileFn', fr: 'c' } },
        { output: { id: '3', op: { $new: './one.txt' }, ty: 'Text', to: 'File', fr: ':~open' } },
        { input: { id: '3', re: '#<File:2>', ty: 'File', fr: 'File' } },
        { output: { id: '4', op: { $as: 'Text' }, ty: 'Type', to: 'File:2', fr: ':fileFn' } },
        { input: { id: '4', re: 'one', ty: 'Text' } },
        { output: { id: 'f', re: 'one', ty: 'Text', to: 'c' } },
        { input: { id: 'a', op: 'lambda', fr: 'c' } },
        { output: { id: '5', op: { $new: './one.txt' }, ty: 'Text', to: 'File', fr: ':~open' } },
        { input: { id: '5', re: '#<File:3>', ty: 'File', fr: 'File' } },
        { output: { id: '6', op: { $as: 'Text' }, ty: 'Type', to: 'File:3', fr: ':lambda:@0' } },
        { input: { id: '6', re: 'one', ty: 'Text' } },
        { output: { id: 'a', re: 'one', ty: ['%t', 'List', 'Text'], to: 'c' } },
        { input: { id: 'p', op: 'param', fr: 'c' } },
        { output: { id: '7', op: { $new: './one.txt' }, ty: 'Text', to: 'File', fr: ':~open' } },
        { input: { id: '7', re: '#<File:4>', ty: 'File', fr: 'File' } },
        { output: { id: '8', op: { $as: 'Text' }, ty: 'Type', to: 'File:4', fr: ':~asText' } },
        { input: { id: '8', re: 'one', ty: 'Text' } },
        { output: { id: 'p', re: 'one', ty: 'Text', to: 'c' } },
      ],
    });
    // An instance numbers its own sends: its reply names the id it gave.
    const [made] = await expectActorBehavior(actor,
      { input: { id: 'k', op: 'inClass', fr: 'c' } },
      { output: { id: expect.any(String), op: { $new: './one.txt' }, ty: 'Text', to: 'File', fr: ':~Reader:1:~make' } },
    );
    const [asked] = await expectActorBehavior(actor,
      { input: { id: made.id, re: '#<File:5>', ty: 'File', fr: 'File', to: ':~Reader:1:~make' } },
      { output: { id: expect.any(String), op: { $as: 'Text' }, ty: 'Type', to: 'File:5', fr: ':~Reader:1:read' } },
    );
    await expectActorBehavior(actor,
      { input: { id: asked.id, re: 'one', ty: 'Text', fr: 'File:5', to: ':~Reader:1:read' } },
      { output: { id: 'k', re: 'one', ty: 'Text', to: 'c' } },
    );
  });
});
