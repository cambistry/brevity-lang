import { compileTree } from '../helpers.js';
import { document as FILE } from '../../../plover/file.mjs';

const remotes = [{ path: 'File', service: FILE }];

describe('a File bound in a function', () => {
  it('a destructure of a File names its members', () => {
    expect(() => compileTree(`
      use File
      @go = {
        f = File("./x.txt")
        text, :path = f
        return text
      }
    `, { remotes })).toThrow("A destructure of 'f', a File, names its members: ':name = f'");
  });
});
