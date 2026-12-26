import { extract } from '../../index.js';
import { compileAst } from '../../src/compile_ast.js';
import { typeProgram } from '../../src/typing.js';

// The typing pass (src/typing.js, notes/typed-tree-2026-12-09.md decisions 1 to 3): every
// expression and binding has a `ty`, a name points to its binding, a function's reply is its
// `replyTy`. Read off the tree codegen is given.
const typed = (source) => compileAst(extract(source).ast, { target: 'js' }, (ast) => ast);

const fnOf = (ast, name) => ast.actors.flatMap(a => a.functions).find(f => f.name === name || f.sourceName === name);

// Each node of a body, in order.
const nodes = (n, out = []) => {
  if (!n || typeof n !== 'object') return out;
  if (Array.isArray(n)) { n.forEach(x => nodes(x, out)); return out; }
  if (typeof n.type === 'string') out.push(n);
  for (const [k, v] of Object.entries(n)) if (k !== 'loc') nodes(v, out);
  return out;
};

const reads = (fn, name) => nodes(fn.body ?? fn.expr).filter(n => (n.type === 'Identifier' || n.type === 'RefRead') && n.name === name);

describe('a name refers to its binding', () => {
  const ast = typed(`
    @f = (n Integer) -> {
      w = () -> n + 1
      v = w()
      return n, v
    }
  `);

  const f = fnOf(ast, '@f');

  const lambda = f.body.find(s => s.name === 'w').value;

  it('a capture is the outer binding itself', () => {
    const inLambda = nodes(lambda.expr).find(n => n.name === 'n');
    const replied = f.body.find(s => s.type === 'Reply').fields.find(x => x.name === 'n');
    expect(inLambda.binding).toBe(replied.binding);
  });

  it('the binding holds the name\'s type, and whether it was written', () => {
    expect(f.params[0].typeEnc).toEqual('Integer');
    const binding = nodes(lambda.expr).find(n => n.name === 'n').binding;
    expect(binding.ty).toEqual('Integer');
    expect(binding.declared).toBe(true);
  });

  it('a function\'s reply is its entries, a lambda\'s call replying its value', () => {
    expect(f.replyTy).toEqual(['Integer', 'Integer']);
    expect(lambda.replyTy).toEqual(['Integer']);
  });
});

describe('an inferred bind is not a written one', () => {
  const ast = typed(`
    @f = {
      v = [1, null]
      t List[Integer] = [1]
      return v, t
    }
  `);

  const f = fnOf(ast, '@f');

  it('a List holds the types of what it holds, and its bind is inferred', () => {
    const v = f.body.find(s => s.name === 'v');
    expect(v.value.ty).toEqual(['%t', 'List', [['%or', 'Integer', null]]]);
    expect(f.replyTy).toEqual([['%t', 'List', [['%or', 'Integer', null]]], ['%t', 'List', ['Integer']]]);
  });

  it('a written type is declared', () => {
    const [v, t] = ['v', 't'].map(n => f.body.find(s => s.type === 'Reply').fields.find(x => x.name === n).binding);
    expect(v.declared).toBe(false);
    expect(t.declared).toBe(true);
  });
});

describe('a name narrowed where it\'s read', () => {
  const ast = typed(`
    @guarded = (m Integer | null) -> {
      if m == null { return 0 }
      return m + 1
    }
    @branches = (m Integer | null) -> {
      return if (m == null) 0 else m
    }
  `);

  it('after a null guard, without its null', () => {
    expect(fnOf(ast, '@guarded').replyTy).toEqual(['Integer']);
    expect(reads(fnOf(ast, '@guarded'), 'm').at(-1).ty).toEqual('Integer');
  });

  it('in an if\'s branches', () => {
    expect(fnOf(ast, '@branches').replyTy).toEqual(['Integer']);
    const [tested, read] = reads(fnOf(ast, '@branches'), 'm');
    expect(tested.ty).toEqual(['%or', 'Integer', null]);
    expect(read.ty).toEqual('Integer');
  });
});

describe('a call\'s reply', () => {
  const ast = typed(`
    Box = () -> *{
      @get = { return 2 }
    }
    fact = (k Integer) -> if (k <= 1) 1 else k * fact(k - 1)
    apply = (g (Integer) -> (Integer)) -> { return g(2) }
    @f = (b Box | null) -> {
      if b == null { return 0, 0, 0 }
      return b.get(), fact(3), apply((x) -> x + 1)
    }
  `);

  const f = fnOf(ast, '@f');

  it('a recursive function\'s, its recursive path left out until it holds', () => {
    expect(fnOf(ast, 'fact').replyTy).toEqual(['Integer']);
  });

  it('a call on an instance: its class\'s function\'s', () => {
    expect(nodes(f.body).find(n => n.type === 'DotCallExpr').ty).toEqual('Integer');
  });

  it('a lambda\'s param takes the type of the one it\'s given for', () => {
    const lambda = nodes(f.body).find(n => n.type === 'Function');
    expect(reads(lambda, 'x')[0].ty).toEqual('Integer');
    expect(lambda.replyTy).toEqual(['Integer']);
    expect(f.replyTy).toEqual(['Integer', 'Integer', 'Integer']);
  });
});

describe('a destructured name', () => {
  const ast = typed(`
    @f = (n Integer) -> {
      span = (k Integer) -> {
        if k <= 1 { return (1, 1) }
        lo, hi = span(k - 1)
        return (lo, hi + k)
      }
      x, y = span(n)
      return x, y
    }
  `);

  const f = fnOf(ast, '@f');

  const span = f.body.find(s => s.name === 'span').value;

  it('takes its slot of the value\'s reply, inferred', () => {
    const binding = f.body.find(s => s.type === 'Reply').fields.find(x => x.name === 'x').binding;
    expect(binding.ty).toEqual('Integer');
    expect(binding.declared).toBe(false);
    expect(f.replyTy).toEqual(['Integer', 'Integer']);
  });

  it('of a recursive call: on its path, left out until the reply holds', () => {
    expect(reads(span, 'hi')[0].ty).toEqual('Integer');
    expect(span.replyTy).toEqual(['Integer', 'Integer']);
  });
});

describe('a value no rule types', () => {
  it('is the one the typer gives back, and validate refuses it after its own checks', () => {
    const source = '@f = () -> "a" + true\n';
    expect(typeProgram(extract(source).ast)).toEqual(expect.objectContaining({ type: 'BinaryExpr' }));
    expect(() => typed(source)).toThrow("'+' adds numbers, or joins two Texts or two Lists, got a Text and a Boolean");
  });
});
