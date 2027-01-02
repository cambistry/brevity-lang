import { compileTree } from '../helpers.js';
import { domDocument as HTML_MANIFEST } from '../../../src/codegen/browser/runtime.js';

// Markup's `#{…}` takes one value, as a Text's does (src/validate.js): a call replying several, a
// named one or none is refused as it compiles.
describe("markup's #{…} of a call — compile errors", () => {
  it('refuses several values', () => {
    expect(() => compileTree(`
      use :p = HTML
      t = () -> (1, 2)
      @go = () -> <p>#{t()}</p>
    `, { remotes: [{ path: 'HTML', service: HTML_MANIFEST }] })).toThrow("'t()' replies 2 values, and this takes one value");
  });

  it('refuses a named value', () => {
    expect(() => compileTree(`
      use :p = HTML
      n = (k Text) -> { return k, z: 1 }
      @go = () -> <p>#{n("a")}</p>
    `, { remotes: [{ path: 'HTML', service: HTML_MANIFEST }] })).toThrow("'n()' replies Text, z: Integer, and this takes one value");
  });

  it('refuses none', () => {
    expect(() => compileTree(`
      use :p = HTML
      e = () -> ()
      @go = () -> <p>#{e()}</p>
    `, { remotes: [{ path: 'HTML', service: HTML_MANIFEST }] })).toThrow("'e()' replies 0 values, and this takes one value");
  });
});
