import { compileTree, functionIn, printContract } from '../helpers.js';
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

// A handler is a silent function's body, and empty braces are an empty one
// (notes/a-silent-tail-2026-12-28.md).
describe('an event handler of empty braces', () => {
  it('is an empty body, as one of statements is a body', () => {
    const tree = compileTree(`
      use HTML::div
      @create = () -> <div onclick={ }></div>
    `, { remotes: [{ path: 'HTML', service: HTML_MANIFEST }] });
    const handler = functionIn(tree, '@create:@0');
    expect(handler.body).toEqual([]);
    expect(printContract(handler)).toBe('@create:@0 replies null, () -> (), as a value () -> (), at :create:@0');
  });
});

// A type a dependency's document declares is named bare, and is that document's
// (src/type_names.js): `Element` is `HTML:Element`, which an `li` is, so the bind holds the `li` it
// constructs, asking it nothing (src/as_check.js): no type is written to ask for.
describe('an element bound by a type its document declares', () => {
  it("is that document's type, and holds what it constructs as it is", () => {
    const tree = compileTree(`
      use :ul, :li = HTML
      list = <ul id="list"></ul>
      @go! = (t Text) -> {
        c Element = li(children: [t])
        list.append!(c)
      }
    `, { remotes: [{ path: 'HTML', service: HTML_MANIFEST }] });
    const bind = functionIn(tree, '@go!').body.find(s => s.type === 'Assign' && s.name === 'c');
    expect(printContract(bind)).toBe('c HTML:Element');
  });
});
