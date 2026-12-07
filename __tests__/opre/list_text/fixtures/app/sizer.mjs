// The sizes of the Texts it's sent, read plain: on the wire a Text's `\` is `\\` and its `#<` is
// `\#<` (notes/opre-text-and-addresses-2026-11-27.md). A List arrives as its cells (head, tail).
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
      const op = Array.isArray(msg.op) ? msg.op[msg.op.length - 1] : msg.op;
      if (op === 'take.') sizes = items(msg.op[0][0].ts).map(t => BigInt([...plain(t)].length));
      else binding.post({ id: msg.id, re: [sizes], ty: [['%t', 'List', ['Integer']]], to: msg.from });
    },
  };
}

export default { document, create };
