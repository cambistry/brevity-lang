// The sizes of the Texts it's sent, read plain: on the wire a Text's `\` is `\\` and its `#<` is
// `\#<` (notes/plover-text-and-addresses-2026-11-27.md). A List's tag is its elements' types by
// position, so a List of one is that element (notes/plover-list-tags-2026-12-10.md).
// `take.` keeps them, silently; `last` answers them.
export const document = {
  public: {
    'take.': [{ args: [{ ts: ['%t', 'List', ['Text']] }], writes: true }],
    last: [{ re: [['%t', 'List', ['Integer']]], writes: false }],
  },
};

const plain = (t) => t.replace(/\\(\\|#<)/g, '$1');
const items = (l) => {
  if (Array.isArray(l)) return l;
  const out = [];
  for (let c = l; c != null && !Array.isArray(c); c = c.tail) out.push(c.head);
  return out;
};

function create(binding) {
  let sizes = [];
  return {
    receive(msg) {
      const op = typeof msg.op === 'string' ? msg.op : Object.keys(msg.op)[0];
      const one = (t) => Array.isArray(t) && t.length === 3 && typeof t[2] === 'string';
      if (op === 'take.') sizes = (one(msg.ty.ts) ? [Object.values(msg.op)[0].ts] : items(Object.values(msg.op)[0].ts)).map(t => BigInt([...plain(t)].length));
      else binding.post({ id: msg.id, re: sizes.length === 1 ? sizes[0] : sizes, ty: ['%t', 'List', ...(sizes.length === 0 ? [] : [sizes.length === 1 ? 'Integer' : sizes.map(() => 'Integer')])], to: msg.fr });
    },
  };
}

export default { document, create };
