// Greets a name.
export const document = {
  public: {
    greet: ['=f', { args: { name: 'Text' }, re: 'Text', writes: false }],
  },
};

function create(binding) {
  return {
    receive(msg) {
      const [{ name }] = Object.values(msg.op);
      binding.post({ id: msg.id, re: `hello, ${name}`, ty: 'Text', to: msg.fr });
    },
  };
}

export default { document, create };
