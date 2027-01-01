// Writes config.json through the host's File, as any actor beside an app does: never
// through Node's fs. `where` says which File the host gave it.
export const document = {
  public: {
    'write!': ['=f', { args: { text: 'Text' }, re: 'Text', writes: true }],
    where: ['=f', { re: 'File', writes: false }],
  },
};

function create(binding) {
  let seq = 0;
  const waiting = new Map();
  const ask = (msg) => new Promise((resolve) => {
    const id = `w${++seq}`;
    waiting.set(id, resolve);
    binding.post({ ...msg, id });
  });
  const config = () => ask({ op: { $new: './config.json' }, ty: 'Text', to: 'File' });
  return {
    async receive(msg) {
      if (msg.op === undefined) { waiting.get(msg.id)?.(msg); waiting.delete(msg.id); return; }
      const made = await config();
      if (msg.op === 'where') {
        binding.post({ id: msg.id, re: made.re, ty: 'File', to: msg.fr });
        return;
      }
      const [{ text }] = Object.values(msg.op);
      const to = made.re.replace(/^#<|>$/g, '');
      const done = await ask({ op: { 'write!': [text, {}] }, to });
      binding.post({ id: msg.id, re: done.re, ty: 'Text', to: msg.fr });
    },
  };
}

export default { document, create };
