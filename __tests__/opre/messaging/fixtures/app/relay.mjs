// Asks the greeter from a scope of its own, `:waiting`, and answers with the reply that
// comes back addressed there.
export const document = {
  public: {
    relay: [{ args: [{ name: 'Text' }], re: ['Text'], writes: false }],
  },
};

function create(binding) {
  const asked = new Map();
  return {
    receive(msg) {
      if (msg.op === undefined) {
        const caller = asked.get(msg.id);
        asked.delete(msg.id);
        binding.post({ id: caller.id, re: [`${msg.re[0]}, at ${msg.to}`], ty: ['Text'], to: caller.from });
        return;
      }
      const id = `r${msg.id}`;
      asked.set(id, msg);
      binding.post({ id, op: msg.op, ty: msg.ty, to: './greeter', from: ':waiting' });
    },
  };
}

export default { document, create };
