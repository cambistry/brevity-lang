import { extract } from '../../index.js';

// ─────────────────────────────────────────────────────────────────────────────
// Grammar: the silent field type survives into the type declaration AST
// ─────────────────────────────────────────────────────────────────────────────

describe('reference fields — captured in the type declaration', () => {
  const typeDeclNamed = (ast, name) => {
    let decl = null;
    const walk = (n) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) return n.forEach(walk);
      if ((n.type === 'TypeDecl' || n.type === 'TypeDeclaration') && n.name === name) decl ??= n;
      for (const k of Object.keys(n)) if (k !== 'type') walk(n[k]);
    };
    walk(ast);
    return decl;
  };

  it('records a silent reference field with its `() => .` signature', () => {
    const { ast } = extract(`
      term Sink(push.: () => .)
      @go = () -> result: 1
    `);
    const decl = typeDeclNamed(ast, 'Sink');
    expect(decl).toBeTruthy();
    // The field's declared type must retain the silent-output arrow so
    // downstream discipline selection can distinguish it from a value field.
    const field = decl.fields.find(f => f.name === 'push');
    expect(field).toBeTruthy();
    expect(field.paramTypeEnc).toEqual(['%f', { writes: true }]);
  });
});
