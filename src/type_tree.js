// A type as the parser's type grammar reads it (src/parser.js), before it is
// encoded as an Wire type (src/wire_types.js). `renderType` gives the text the
// AST holds for a type.
//
//   { k: 'name', path: ['Svc', 'Point'] }       `Svc::Point`; `['@Pub']` for `@Pub`
//   { k: 'of', container: 'List', args }        `List[Integer]`, `Map[Text, Integer]`
//   { k: 'union', members: [node…] }            `A | B`, `A | null`
//   { k: 'null' }                               the `null` of `A | null`
//   { k: 'shape', fields: [{ name, type }] }    `(Text, n: Integer)`; name null if positional
//   { k: 'fn', inputs, outputs, alternatives, arrow, silent, returnsSelf, orSelf }
//                                               `(Integer) -> (Text)`; inputs and outputs
//                                               are `[{ name?, type }]`
//   { k: 'ctor', params, iface, arrow }         `(p: Integer) -> *{ … }`, `(Integer) -> *{ … }`; params are
//                                               `[{ name, key, type, text, positional, optional, ref, readonly }]`,
//                                               `text` the param's type as the AST holds it
//   { k: 'cell', type, readOnly }               `*Type`, `&Type`
//   { k: 'iface', text }                        `{ … }`, as service document text

export const TT = {
  name: (path) => ({ k: 'name', path }),
  of: (container, args) => ({ k: 'of', container, args }),
  union: (a, b) => ({ k: 'union', members: [...(a.k === 'union' ? a.members : [a]), b] }),
  null: () => ({ k: 'null' }),
  shape: (fields) => ({ k: 'shape', fields }),
  fn: (f) => ({
    k: 'fn', inputs: f.inputs, outputs: f.outputs, arrow: f.arrow ?? '->',
    ...(f.alternatives && { alternatives: f.alternatives }),
    ...(f.silent && { silent: true }), ...(f.returnsSelf && { returnsSelf: true }), ...(f.orSelf && { orSelf: true }),
  }),
  ctor: (params, iface, arrow) => ({ k: 'ctor', params, iface, arrow: arrow ?? '->' }),
  cell: (type, readOnly = false) => ({ k: 'cell', type, readOnly }),
  iface: (text) => ({ k: 'iface', text }),
};

// A side's entries, its optional ones bracketed in the one shape (notes/optional-params-2026-12-04.md).
const side = (items) => {
  const text = (i) => (i.name != null ? `${i.name}: ${renderType(i.type)}` : renderType(i.type));
  const group = (named, optional) => items.filter(i => (i.name != null) === named && !!i.optional === optional).map(text);
  const bracket = (xs) => (xs.length ? [`[${xs.join(', ')}]`] : []);
  return [...group(false, false), ...bracket(group(false, true)), ...group(true, false), ...bracket(group(true, true))].join(', ');
};

export function renderType(node) {
  switch (node.k) {
    case 'name': return node.path.join('::');
    case 'of': return `${node.container}[${node.args.map(renderType).join(', ')}]`;
    case 'union': return node.members.map(renderType).join(' | ');
    case 'null': return 'null';
    case 'shape': return `(${side(node.fields)})`;
    case 'fn': {
      if (node.silent) return `(${side(node.inputs)}) => .`;
      if (node.returnsSelf) return `(${side(node.inputs)}) ${node.arrow} self`;
      const shapes = (node.alternatives ?? [node.outputs]).map(alt => `(${side(alt)})`).join(' | ');
      return `(${side(node.inputs)}) ${node.arrow} ${shapes}${node.orSelf ? ' | self' : ''}`;
    }
    // A positional param of no name is its type alone, as an interface writes it.
    case 'ctor': return `(${node.params.map(p => (p.positional ? (p.name == null ? p.text : `${p.name} ${p.text}`) : `${p.name}: ${p.text}`)).join(', ')}) -> *${node.iface}`;
    case 'cell': return `${node.readOnly ? '&' : '*'}${renderType(node.type)}`;
    case 'iface': return node.text;
    default: throw new Error(`Unknown type node '${node.k}'`);
  }
}
