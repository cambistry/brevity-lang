// A rest param is the args as a tuple, and a tuple replied bare is the reply's values: a reply of
// the rest param alone (`return xs`, or `xs` as the body's value) is its spread, `return ...xs`,
// the args passed on as they came (notes/tuple-is-a-form-2026-12-07.md).

const FUNCTION_NODES = new Set(['Function', 'FunctionDecl']);

// A reply of one value, the name as it is.
const onlyName = (fields, name) => fields?.length === 1 && fields[0].positional
  && (fields[0].expr ? fields[0].expr.type === 'Identifier' && fields[0].expr.name === name : fields[0].name === name);

function lowerIn(node, name) {
  if (Array.isArray(node)) { node.forEach(n => lowerIn(n, name)); return; }
  if (!node || typeof node !== 'object' || FUNCTION_NODES.has(node.type)) return;
  if ((node.type === 'Reply' || node.type === 'Return') && onlyName(node.fields, name)) {
    node.fields = [{ spread: true, name, type: null }];
    return;
  }
  for (const [k, v] of Object.entries(node)) if (k !== 'loc') lowerIn(v, name);
}

function lowerFunction(fn) {
  const rest = (fn.params || []).find(p => p.rest && p.name);
  if (rest && Array.isArray(fn.body)) {
    lowerIn(fn.body, rest.name);
    const last = fn.body.length - 1;
    const tail = fn.body[last];
    if (tail?.type === 'ImplicitReturn' && tail.expr?.type === 'Identifier' && tail.expr.name === rest.name) {
      fn.body[last] = { type: 'Reply', fields: [{ spread: true, name: rest.name, type: null }], ...(tail.loc && { loc: tail.loc }) };
    }
  }
}

export function lowerRestReplies(node) {
  if (Array.isArray(node)) { node.forEach(lowerRestReplies); return; }
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node.params) && Array.isArray(node.body)) lowerFunction(node);
  for (const [k, v] of Object.entries(node)) if (k !== 'loc') lowerRestReplies(v);
}
