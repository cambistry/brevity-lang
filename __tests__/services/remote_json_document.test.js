import { compileSource } from '../helpers.js';
import { extract } from '../../index.js';
import { readDocument } from '../../src/service_doc.js';

// Compiling against another service's JSON document (notes/plover-type-encoding-2026-11-21.md):
// validation and the effects check read it as they read doc text. An op with no `writes`
// claim is a purported read, today's `~>`: a function not named with a bang may call it,
// and then makes no claim itself.

const remotes = [{ path: 'w', service: { public: {
  total: [{ re: ['Integer'] }],
  peek: [{ re: ['Integer'], writes: false }],
  pop: [{ re: ['Integer'], writes: true }],
  note: [{ args: ['Text'], writes: 'untracked' }],
  scale: [{ args: ['Integer', { by: ['%opt', 'Integer'] }], re: [{ n: 'Integer' }], writes: false }],
} } }];

describe('a JSON document in remotes', () => {
  it('an op with no writes claim: callable from a function with no bang, which then claims nothing', () => {
    const { interface: iface } = compileSource('use W = "w"\n@go = { x Integer = W.total(); return x }\n', { remotes });
    expect(iface.service.public).toEqual({ go: [{ re: ['Integer'] }] });
  });

  it('an op that writes nothing', () => {
    const { interface: iface } = compileSource('use W = "w"\n@go = { x Integer = W.peek(); return x }\n', { remotes });
    expect(iface.service.public).toEqual({ go: [{ re: ['Integer'], writes: false }] });
  });

  it('an op that writes: only from a function with a bang', () => {
    const { interface: iface } = compileSource('use W = "w"\n@go! = { x Integer = W.pop(); return x }\n', { remotes });
    expect(iface.service.public).toEqual({ 'go!': [{ re: ['Integer'], writes: true }] });
  });

  it('an untracked write counts as none', () => {
    const { interface: iface } = compileSource('use W = "w"\n@go = { W.note("hi")...; return 1 }\n', { remotes });
    expect(iface.service.public).toEqual({ go: [{ re: ['Integer'], writes: false }] });
  });

  it('args checked against the signature, an optional named one included', () => {
    expect(() => compileSource('use W = "w"\n@go = { (n: m Integer) = W.scale(2, by: 3); return m }\n', { remotes })).not.toThrow();
    expect(() => compileSource('use W = "w"\n@go = { (n: m Integer) = W.scale(2); return m }\n', { remotes })).not.toThrow();
  });
});

// A document's addresses are in its service's terms: `:Point` is the service's own.
// Read here, each is in this file's terms, as any Plover value's addresses are when it
// passes between perspectives.
describe('a document read from another service', () => {
  const doc = {
    public: {
      origin: [{ re: [':Point'], writes: false }],
      count: [{ re: ['Integer'], writes: false }],
      move: [{ args: [':Point', { by: ['%t', 'List', [':Point']] }], re: [':T'], writes: false }],
    },
    types: { ':Point': ['Integer', 'Integer'] },
    ':T': { public: { $new: [{ re: [':T'], writes: false }] }, instance: {} },
  };

  it("puts the service's own addresses under its path", () => {
    const read = readDocument(doc, './svc');
    expect(read.origin[0].returns[0].typeEnc).toBe('./svc:Point');
    expect(read.move[0].params.map(p => p.typeEnc)).toEqual(['./svc:Point', ['%t', 'List', ['./svc:Point']]]);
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
