import { createActor, expectActorBehavior } from '../helpers.js';
import { document as FILE } from '../../wire/file.mjs';

// An actor a function returns, bound to Text, is asked for its Text (`$as`), as one made in place:
// in a handler, a lambda and a class's function, by a local function or the file's; and one a
// function is given, typed as the File it is; and the call bound typed itself, no name between.
// The host is played by the test.

const script = `
  use File
  open = (n Text) -> File("./#{n}")
  Reader = () -> *{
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
  @direct = {
    t Text = open("one.txt")
    return t
  }
  @asFile = {
    f = open("one.txt")
    g File = f
    t Text = g
    return t
  }
  @asFileInLambda = {
    return List.map(["one.txt"], (n Text) -> {
      f = open(n)
      g File = f
      t Text = g
      return t
    })
  }
  @directInLambda = {
    return List.map(["one.txt"], (n Text) -> {
      t Text = open(n)
      return t
    })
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
        { input: { id: 'd', op: 'direct', fr: 'c' } },
        { output: { id: '9', op: { $new: './one.txt' }, ty: 'Text', to: 'File', fr: ':~open' } },
        { input: { id: '9', re: '#<File:5>', ty: 'File', fr: 'File' } },
        { output: { id: '10', op: { $as: 'Text' }, ty: 'Type', to: 'File:5', fr: ':direct' } },
        { input: { id: '10', re: 'one', ty: 'Text' } },
        { output: { id: 'd', re: 'one', ty: 'Text', to: 'c' } },
        { input: { id: 'l', op: 'directInLambda', fr: 'c' } },
        { output: { id: '11', op: { $new: './one.txt' }, ty: 'Text', to: 'File', fr: ':~open' } },
        { input: { id: '11', re: '#<File:6>', ty: 'File', fr: 'File' } },
        { output: { id: '12', op: { $as: 'Text' }, ty: 'Type', to: 'File:6', fr: ':directInLambda:@0' } },
        { input: { id: '12', re: 'one', ty: 'Text' } },
        { output: { id: 'l', re: 'one', ty: ['%t', 'List', 'Text'], to: 'c' } },
        { input: { id: 'g', op: 'asFile', fr: 'c' } },
        { output: { id: '13', op: { $new: './one.txt' }, ty: 'Text', to: 'File', fr: ':~open' } },
        { input: { id: '13', re: '#<File:7>', ty: 'File', fr: 'File' } },
        { output: { id: '14', op: { $as: 'Text' }, ty: 'Type', to: 'File:7', fr: ':asFile' } },
        { input: { id: '14', re: 'one', ty: 'Text' } },
        { output: { id: 'g', re: 'one', ty: 'Text', to: 'c' } },
        { input: { id: 'h', op: 'asFileInLambda', fr: 'c' } },
        { output: { id: '15', op: { $new: './one.txt' }, ty: 'Text', to: 'File', fr: ':~open' } },
        { input: { id: '15', re: '#<File:8>', ty: 'File', fr: 'File' } },
        { output: { id: '16', op: { $as: 'Text' }, ty: 'Type', to: 'File:8', fr: ':asFileInLambda:@0' } },
        { input: { id: '16', re: 'one', ty: 'Text' } },
        { output: { id: 'h', re: 'one', ty: ['%t', 'List', 'Text'], to: 'c' } },
      ],
    });
    // An instance numbers its own sends: its reply names the id it gave.
    const [made] = await expectActorBehavior(actor,
      { input: { id: 'k', op: 'inClass', fr: 'c' } },
      { output: { id: expect.any(String), op: { $new: './one.txt' }, ty: 'Text', to: 'File', fr: ':~Reader:1:~make' } },
    );
    const [asked] = await expectActorBehavior(actor,
      { input: { id: made.id, re: '#<File:9>', ty: 'File', fr: 'File', to: ':~Reader:1:~make' } },
      { output: { id: expect.any(String), op: { $as: 'Text' }, ty: 'Type', to: 'File:9', fr: ':~Reader:1:read' } },
    );
    await expectActorBehavior(actor,
      { input: { id: asked.id, re: 'one', ty: 'Text', fr: 'File:9', to: ':~Reader:1:read' } },
      { output: { id: 'k', re: 'one', ty: 'Text', to: 'c' } },
    );
  });
});

// A function's value that is a call replying an actor, its type another kind, is the actor asked
// for it: a one-expression function's, a returned one's, a guard's, a named slot's and a lambda's;
// and a typed bind of the call in an `if`'s branch.
const valued = `
  use File
  open = (n Text) -> File("./#{n}")
  whole = (n Text) : Text -> open(n)
  braced = (n Text) : Text -> {
    return open(n)
  }
  guarded = (n Text, c Boolean) : Text -> {
    if c { return open(n) }
    return "no"
  }
  named = (n Text) : (t: Text) -> (t: open(n))
  @whole = { return whole("one.txt") }
  @braced = { return braced("one.txt") }
  @guarded = { return guarded("one.txt", true) }
  @named = { return ...named("one.txt") }
  @lambda = {
    f = (n Text) : Text -> open(n)
    return f("one.txt")
  }
  @inBranch = {
    if List.size([1]) == 1 {
      t Text = open("one.txt")
      return t
    }
    return "no"
  }
`;

describe('a function\'s value that is an actor, typed as another kind', () => {
  it('is asked for it: one expression, returned, in a guard, in a named slot, a lambda\'s; bound in a branch', async () => {
    await createActor(valued, {
      compileOptions: { remotes },
      expects: [
        { input: { id: 'w', op: 'whole', fr: 'c' } },
        { output: { id: '1', op: { $new: './one.txt' }, ty: 'Text', to: 'File', fr: ':~open' } },
        { input: { id: '1', re: '#<File:1>', ty: 'File', fr: 'File' } },
        { output: { id: '2', op: { $as: 'Text' }, ty: 'Type', to: 'File:1', fr: ':~whole' } },
        { input: { id: '2', re: 'one', ty: 'Text' } },
        { output: { id: 'w', re: 'one', ty: 'Text', to: 'c' } },
        { input: { id: 'b', op: 'braced', fr: 'c' } },
        { output: { id: '3', op: { $new: './one.txt' }, ty: 'Text', to: 'File', fr: ':~open' } },
        { input: { id: '3', re: '#<File:2>', ty: 'File', fr: 'File' } },
        { output: { id: '4', op: { $as: 'Text' }, ty: 'Type', to: 'File:2', fr: ':~braced' } },
        { input: { id: '4', re: 'one', ty: 'Text' } },
        { output: { id: 'b', re: 'one', ty: 'Text', to: 'c' } },
        { input: { id: 'g', op: 'guarded', fr: 'c' } },
        { output: { id: '5', op: { $new: './one.txt' }, ty: 'Text', to: 'File', fr: ':~open' } },
        { input: { id: '5', re: '#<File:3>', ty: 'File', fr: 'File' } },
        { output: { id: '6', op: { $as: 'Text' }, ty: 'Type', to: 'File:3', fr: ':~guarded:@0' } },
        { input: { id: '6', re: 'one', ty: 'Text' } },
        { output: { id: 'g', re: 'one', ty: 'Text', to: 'c' } },
        { input: { id: 'n', op: 'named', fr: 'c' } },
        { output: { id: '7', op: { $new: './one.txt' }, ty: 'Text', to: 'File', fr: ':~open' } },
        { input: { id: '7', re: '#<File:4>', ty: 'File', fr: 'File' } },
        { output: { id: '8', op: { $as: 'Text' }, ty: 'Type', to: 'File:4', fr: ':~named' } },
        { input: { id: '8', re: 'one', ty: 'Text' } },
        { output: { id: 'n', re: { t: 'one' }, ty: { t: 'Text' }, to: 'c' } },
        { input: { id: 'l', op: 'lambda', fr: 'c' } },
        { output: { id: '9', op: { $new: './one.txt' }, ty: 'Text', to: 'File', fr: ':~open' } },
        { input: { id: '9', re: '#<File:5>', ty: 'File', fr: 'File' } },
        { output: { id: '10', op: { $as: 'Text' }, ty: 'Type', to: 'File:5', fr: ':lambda:f' } },
        { input: { id: '10', re: 'one', ty: 'Text' } },
        { output: { id: 'l', re: 'one', ty: 'Text', to: 'c' } },
        { input: { id: 'i', op: 'inBranch', fr: 'c' } },
        { output: { id: '11', op: { $new: './one.txt' }, ty: 'Text', to: 'File', fr: ':~open' } },
        { input: { id: '11', re: '#<File:6>', ty: 'File', fr: 'File' } },
        { output: { id: '12', op: { $as: 'Text' }, ty: 'Type', to: 'File:6', fr: ':inBranch:@0' } },
        { input: { id: '12', re: 'one', ty: 'Text' } },
        { output: { id: 'i', re: 'one', ty: 'Text', to: 'c' } },
      ],
    });
  });
});
