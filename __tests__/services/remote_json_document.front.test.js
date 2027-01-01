import { extract } from '../../index.js';
import { readDocument } from '../../src/service_doc.js';

// Compiling against another service's JSON document (notes/wire-type-encoding-2026-11-21.md):
// validation and the effects check read it as they read doc text. An op with no `writes`
// claim is a purported read, today's `~>`: a function not named with a bang may call it,
// and then makes no claim itself.

// A document's addresses are in its service's terms: `:Point` is the service's own.
// Read here, each is in this file's terms, as any Wire value's addresses are when it
// passes between perspectives.
describe('a document read from another service', () => {
  const doc = {
    public: {
      origin: ['=f', { re: ':Point', writes: false }],
      count: ['=f', { re: 'Integer', writes: false }],
      move: ['=f', { args: ['=', ':Point', { by: ['List', ':Point'] }], re: ['&', ':T'], writes: false }],
    },
    types: { ':Point': ['=', 'Integer', 'Integer'] },
    ':T': { public: { $new: ['=f', { re: ['&', ':T'], writes: false }] }, instance: {} },
  };

  it("puts the service's own addresses under its path", () => {
    const read = readDocument(doc, './svc');
    expect(read.origin[0].returns[0].typeEnc).toBe('./svc:Point');
    expect(read.move[0].params.map(p => p.typeEnc)).toEqual(['./svc:Point', ['=t', 'List', ['./svc:Point']]]);
    expect(read.move[0].returns[0].typeEnc).toBe('./svc:T');
    expect(read.__typeDecls.Point.fields.map(f => f.paramTypeEnc)).toEqual(['Integer', 'Integer']);
  });

  it('leaves an address the service reaches through its parent as it is', () => {
    expect(readDocument(doc, './svc').count[0].returns[0].typeEnc).toBe('Integer');
  });

  it("reads the service's types at their addresses there", () => {
    const read = readDocument(doc, './svc');
    expect(read.origin[0].returns[0].typeEnc).toBe('./svc:Point');
    expect(read.__typeDecls.Point.fields.map(f => f.name)).toEqual(['0', '1']);
  });

  it("names a type as this file's own spelling of it does", () => {
    const { ast } = extract('use Svc = "./svc"\n@go = (p Svc::Point) -> 1\n', { remotes: [{ path: './svc', service: doc }] });
    const [param] = ast.actors[0].functions.find(f => f.name === '@go').params;
    expect(param.typeEnc).toBe(readDocument(doc, './svc').origin[0].returns[0].typeEnc);
  });
});
