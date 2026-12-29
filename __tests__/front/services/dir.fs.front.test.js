import { compileTree } from '../helpers.js';
import { document as DIR } from '../../../wire/dir.mjs';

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
      @watch. = { sub ds, (k Text) -> () }
    `, { remotes })).toThrow("'sub ds': a Dir's changes have no value now; 'sub... ds' hears each one");
  });
});

// An entry's write, lowered to its call, is a write: a lambda's last line, it's never the value
// (src/type_infer.js lowerBodyValues).
describe("a Dir's entry write as a body's last line", () => {
  it('stays a statement', () => {
    const tree = compileTree(`
      use Dir
      term Doc(Text)
      ds = Dir[Doc]("./t/*.md")
      @bang! = (ks List[Text]) -> {
        over(ks) (n Text) -> { ds[n] <- Doc("x") }
      }
    `, { remotes });
    const fns = [];
    const walk = (x) => { if (!x || typeof x !== 'object') return; if (x.type === 'Function') fns.push(x); Object.values(x).forEach(walk); };
    walk(tree.actors);
    expect(fns.map(f => f.body.at(-1).type)).toEqual(['ExprStatement']);
  });
});
