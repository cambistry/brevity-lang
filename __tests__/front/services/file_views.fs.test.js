import { compileTree } from '../helpers.js';
import { document as FILE } from '../../../plover/file.mjs';

const remotes = [{ path: 'File', service: FILE }];

describe('a File of a type — compile errors', () => {
  it('a File holds a type of one Text field', () => {
    expect(() => compileTree(`
      use File
      term Pair(a: Text, b: Text)
      p = File[Pair]("./p")
      @go = () -> 1
    `, { remotes })).toThrow("'File[Pair]': a File holds Text, so its type is one of one Text field, as 'term Lines(Text)'");
  });

  it('a list is not what a File holds', () => {
    expect(() => compileTree(`
      use File
      p = File[List[Text]]("./p")
      @go = () -> 1
    `, { remotes })).toThrow("'File[List[Text]]': a File holds Text, so its type is one of one Text field, as 'term Lines(Text)'");
  });

  it('the type of what it holds is given to a service\'s construction', () => {
    expect(() => compileTree(`
      term Lines(Text)
      mk = (t Text) -> t
      p = mk[Lines]("./p")
      @go = () -> 1
    `)).toThrow("'mk[Lines](…)': a type of what it holds is given to the construction of a service, as 'File[Lines](…)'");
  });

  it('the type is followed by the construction\'s args', () => {
    expect(() => compileTree(`
      use File
      term Lines(Text)
      p = File[Lines]
      @go = () -> 1
    `, { remotes })).toThrow("'File[Lines]' is a construction: its args follow, 'File[Lines](…)'");
  });
});
