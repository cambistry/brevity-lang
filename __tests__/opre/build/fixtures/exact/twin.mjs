// Greets a name.
export const document = {
  public: {
    greet: [{ args: [{ name: 'Text' }], re: ['Text'], writes: false }],
  },
};

function create(binding) {
  return {
    receive(msg) {
      const [[{ name }]] = msg.op;
      binding.post({ id: msg.id, re: [`hello, ${name}`], ty: ['Text'], to: msg.from });
    },
  };
}

export default { document, create };
