import { compileTree } from '../helpers.js';
import { domDocument as HTML_MANIFEST } from '../../../src/codegen/browser/runtime.js';

describe('binding an element projection', () => {
  it('through `::` is an error that names the form', () => {
    expect(() => compileTree(`
      use HTML::div
      TextDiv = (initial Text) -> *{
        text *Text = initial
        as HTML::div = () -> <div>{ text }</div>
      }
      @go = {
        t = TextDiv("a")
        el HTML::div = t
        return 1
      }
    `, { remotes: [{ path: 'HTML', service: HTML_MANIFEST }] })).toThrow("'HTML::div' names a class, and '::' is for types — annotate it 'el div'");
  });
});
