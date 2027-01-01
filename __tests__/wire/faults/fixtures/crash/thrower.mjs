// Throws outside any handler, a turn after it is told to: the process crashes.
export const document = {
  public: {
    'go.': ['=f', { writes: true }],
  },
};

function create() {
  return {
    receive() {
      setTimeout(() => { throw new Error('kaboom'); }, 0);
    },
  };
}

export default { document, create };
