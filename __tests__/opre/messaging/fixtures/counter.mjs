// A count shared by whoever uses it: one actor, however many apps use it.
export const document = {
  public: {
    'bump!': [{ re: ['Integer'], writes: true }],
  },
};

function create(binding) {
  let n = 0n;
  return {
    receive(msg) {
      n += 1n;
      binding.post({ id: msg.id, re: [n], ty: ['Integer'], to: msg.from });
    },
  };
}

export default { document, create };
