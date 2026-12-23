import { compileTree } from '../helpers.js';
import { document as DIR } from '../../../plover/dir.mjs';

const remotes = [{ path: 'Dir', service: DIR }];

describe('a Dir — compile errors', () => {
  it('an entry is read, written, subscribed to or sent a File call, not held', () => {
    expect(() => compileTree(`
      use Dir
      ds = Dir("./t/*.md")
      @go = (k Text) -> {
        f = ds[k]
        return f
      }
    `, { remotes })).toThrow("'ds[…]': a Dir's entry is read as its type");
  });

  it('its changes have no value now: only sub... takes them', () => {
    expect(() => compileTree(`
      use Dir
      ds = Dir("./t/*.md")
      @watch. = { sub ds, (k Text) -> {} }
    `, { remotes })).toThrow("'sub ds': a Dir's changes have no value now; 'sub... ds' hears each one");
  });
});
