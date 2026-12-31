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

// A field set from a call takes the call's reply, as a cell's set does: the call bound first,
// then the field set from that name.
describe('a field set from a call', () => {
  it('binds the call first, and sets the field from it', () => {
    const tree = compileTree(`
      use Svc = "svc" as { note () -> (Text) }
      use :div = HTML
      shown = <div></div>
      @show! = () -> {
        shown.inner_html <- Svc.note()
      }
    `, { remotes: [{ path: 'HTML', service: HTML_MANIFEST }] });
    const body = functionIn(tree, '@show!').body;
    const set = body.findIndex(s => s.type === 'ActorFieldSet');
    const bound = body.slice(0, set);
    expect(bound.map(printContract)).toEqual(['asraw2_asraw1_inner_html Text', 'asraw1_inner_html Text']);
    expect(bound[0].value.type).toBe('DotCallExpr');
    expect(printContract(body[set])).toBe('shown.inner_html <- tagged "Text"');
    expect(body[set].value).toEqual(expect.objectContaining({ type: 'Identifier', name: 'asraw1_inner_html' }));
  });
});
