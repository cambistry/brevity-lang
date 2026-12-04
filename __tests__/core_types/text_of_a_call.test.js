import { expectBehavior } from '../helpers.js';

// A Text function's subject may be any expression giving Text: a list's element (defaulted,
// as it may be null), a call's reply, a cell, as well as a local.
describe('a Text function of a value a call gives', () => {
  const script = `
    words *List[Text] = ["b", "cc"]
    name = () -> "ann"
    @first = (ts List[Text]) -> Text.size(List.first(ts) ?? "")
    @last = (ts List[Text]) -> Text.upper(List.last(ts) ?? "")
    @replied = { return Text.upper(name()) }
    @cell = { return Text.size(List.last(words) ?? "") }
  `;

  it("a list's first and last element", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[['ab', 'c']], 'first'], ty: [[['%t', 'List', ['Text']]]], from: 'c' } },
      { output: { id: '1', re: [2], ty: ['Integer'], to: 'c' } },
      { input: { id: '2', op: [[['ab', 'c']], 'last'], ty: [[['%t', 'List', ['Text']]]], from: 'c' } },
      { output: { id: '2', re: ['C'], ty: ['Text'], to: 'c' } },
    );
  });

  it("a call's reply, and a cell's element", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'replied', from: 'c' } },
      { output: { id: '1', re: ['ANN'], ty: ['Text'], to: 'c' } },
      { input: { id: '2', op: 'cell', from: 'c' } },
      { output: { id: '2', re: [2], ty: ['Integer'], to: 'c' } },
    );
  });
});
