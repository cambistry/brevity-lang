// Ends the process it runs in with the code it is given.
export const document = {
  public: {
    'stop.': ['=f', { args: { code: 'Integer' }, writes: true }],
  },
};

function create(binding) {
  return {
    receive(msg) {
      const [{ code }] = Object.values(msg.op);
      binding.process.exit(Number(code));
    },
  };
}

export default { document, create };
